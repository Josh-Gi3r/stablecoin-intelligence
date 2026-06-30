/**
 * One-time enrichment script: fetch Twitter, Telegram, GitHub, whitepaper,
 * and homepage from CoinGecko for each coin that has a coingeckoId.
 * Saves results directly to the DB. Run once.
 *
 * Usage: node scripts/enrich-social-links.mjs
 */

import pg from 'pg';
import https from 'https';

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.POSTGRES_URL });

const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY || '';
const DELAY_MS = 1500; // stay within free tier rate limits

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const options = {
      headers: {
        'User-Agent': 'stablecoinintel-enrichment/1.0',
        ...(COINGECKO_API_KEY ? { 'x-cg-pro-api-key': COINGECKO_API_KEY } : {}),
      },
    };
    https.get(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: null });
        }
      });
    }).on('error', reject);
  });
}

async function fetchCoinLinks(cgId) {
  const url = `https://pro-api.coingecko.com/api/v3/coins/${cgId}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`;
  const { status, body } = await httpsGet(url);
  if (status !== 200 || !body) return null;

  const links = body.links || {};
  const homepage = (links.homepage || []).filter(Boolean)[0] || null;
  const whitepaper = body.links?.whitepaper || null;
  const twitterHandle = links.twitter_screen_name || null;
  const twitterUrl = twitterHandle ? `https://twitter.com/${twitterHandle}` : null;
  const telegramId = links.telegram_channel_identifier || null;
  const telegramUrl = telegramId ? `https://t.me/${telegramId}` : null;
  const githubUrls = (links.repos_url?.github || []).filter(Boolean);
  const githubUrl = githubUrls[0] || null;

  return { homepage, whitepaper, twitterUrl, telegramUrl, githubUrl };
}

async function main() {
  const { rows: coins } = await pool.query(
    `SELECT id, ticker, "coingeckoId" FROM "publicStablecoins" WHERE live = 1 AND "coingeckoId" IS NOT NULL ORDER BY "marketCap" DESC NULLS LAST`
  );

  console.log(`Enriching ${coins.length} coins...`);
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (let i = 0; i < coins.length; i++) {
    const coin = coins[i];
    try {
      const links = await fetchCoinLinks(coin.coingeckoId);
      if (!links) {
        skipped++;
        console.log(`[${i + 1}/${coins.length}] SKIP ${coin.ticker} (${coin.coingeckoId}) - no data`);
        await sleep(DELAY_MS);
        continue;
      }

      await pool.query(
        `UPDATE "publicStablecoins" SET
          "website" = COALESCE("website", $1),
          "whitepaper" = COALESCE("whitepaper", $2),
          "twitterUrl" = COALESCE("twitterUrl", $3),
          "telegramUrl" = COALESCE("telegramUrl", $4),
          "githubUrl" = COALESCE("githubUrl", $5)
        WHERE id = $6`,
        [links.homepage, links.whitepaper, links.twitterUrl, links.telegramUrl, links.githubUrl, coin.id]
      );

      updated++;
      console.log(`[${i + 1}/${coins.length}] OK ${coin.ticker} | twitter:${links.twitterUrl || '-'} telegram:${links.telegramUrl || '-'} github:${links.githubUrl || '-'}`);
    } catch (err) {
      errors++;
      console.error(`[${i + 1}/${coins.length}] ERROR ${coin.ticker}: ${err.message}`);
    }

    await sleep(DELAY_MS);
  }

  console.log(`\nDone. Updated: ${updated}, Skipped: ${skipped}, Errors: ${errors}`);
  await pool.end();
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

/**
 * One-shot backfill script — fetches 365 days of daily price data from
 * CoinGecko for the top stablecoins and stores them in stablecoinPriceHistory.
 *
 * Usage:
 *   POSTGRES_URL=... tsx server/scripts/backfill-price-history.ts
 *
 * Or via package.json: pnpm run backfill:history
 *
 * CoinGecko free tier has a 10-30 req/min rate limit.
 * We wait 8s between coins to stay well under that.
 */

import { getMergedCatalogue } from '../routers/stablecoins';
import { ensureBloombergSchema, upsertDailyPrice } from '../services/bloomberg-schema';
import { fetchCoinGeckoHistoricalData } from '../services/coingecko';

const DAYS = 365;
const DELAY_MS = 8_000;
const TOP_N = 60;

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  console.log('[backfill] Ensuring schema...');
  await ensureBloombergSchema();

  console.log('[backfill] Loading catalogue...');
  const coins = await getMergedCatalogue();

  // Only coins with a CoinGecko ID and non-trivial mcap
  const eligible = coins
    .filter(c => c.coinGeckoId && Number(c.marketCap ?? 0) > 1_000_000)
    .sort((a, b) => Number(b.marketCap ?? 0) - Number(a.marketCap ?? 0))
    .slice(0, TOP_N);

  console.log(`[backfill] Backfilling ${eligible.length} coins × ${DAYS} days...`);

  let done = 0;
  for (const coin of eligible) {
    if (!coin.coinGeckoId) continue;
    try {
      const data = await fetchCoinGeckoHistoricalData(coin.coinGeckoId, DAYS);
      const prices = data.prices ?? [];
      const mcaps = data.market_caps ?? [];
      const vols = data.total_volumes ?? [];

      // Build a date-keyed map from price points
      const priceByDate = new Map<string, number>();
      const mcapByDate = new Map<string, number>();
      const volByDate = new Map<string, number>();
      for (const [ts, v] of prices) {
        priceByDate.set(new Date(ts).toISOString().slice(0, 10), v);
      }
      for (const [ts, v] of mcaps) {
        mcapByDate.set(new Date(ts).toISOString().slice(0, 10), v);
      }
      for (const [ts, v] of vols) {
        volByDate.set(new Date(ts).toISOString().slice(0, 10), v);
      }

      let rows = 0;
      for (const [date, price] of priceByDate.entries()) {
        const mcap = mcapByDate.get(date);
        const vol  = volByDate.get(date);
        await upsertDailyPrice(
          coin.ticker,
          date,
          String(price),
          mcap != null ? String(mcap) : null,
          vol  != null ? String(vol)  : null,
        );
        rows++;
      }

      done++;
      console.log(`[backfill] ${done}/${eligible.length} ${coin.ticker} — ${rows} rows`);
    } catch (err) {
      console.warn(`[backfill] Failed for ${coin.ticker}:`, (err as Error).message);
    }

    if (done < eligible.length) {
      await sleep(DELAY_MS);
    }
  }

  console.log('[backfill] Done.');
  process.exit(0);
}

main().catch(err => {
  console.error('[backfill] Fatal:', err);
  process.exit(1);
});

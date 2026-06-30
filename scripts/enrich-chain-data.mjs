/**
 * enrich-chain-data.mjs
 * 
 * Fetches blockchain + contract address data from CoinGecko for all stablecoins
 * that have a coingeckoId but are missing blockchains or contractAddresses.
 * 
 * Run: node scripts/enrich-chain-data.mjs
 */

import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { eq, isNull, or, sql } from 'drizzle-orm';
const POSTGRES_URL = process.env.POSTGRES_URL;
const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY;

if (!POSTGRES_URL) {
  console.error('❌ POSTGRES_URL not set');
  process.exit(1);
}

if (!COINGECKO_API_KEY) {
  console.error('❌ COINGECKO_API_KEY not set');
  process.exit(1);
}

const client = postgres(POSTGRES_URL, { ssl: { rejectUnauthorized: false }, max: 3 });
const db = drizzle(client);

// CoinGecko platform name → our canonical chain name mapping
const PLATFORM_MAP = {
  'ethereum': 'Ethereum',
  'tron': 'Tron',
  'binance-smart-chain': 'BNB Smart Chain',
  'solana': 'Solana',
  'base': 'Base',
  'arbitrum-one': 'Arbitrum One',
  'polygon-pos': 'Polygon',
  'avalanche': 'Avalanche C-Chain',
  'optimistic-ethereum': 'Optimism',
  'fantom': 'Fantom',
  'algorand': 'Algorand',
  'stellar': 'Stellar',
  'the-open-network': 'TON',
  'near-protocol': 'Near',
  'celo': 'Celo',
  'xdai': 'Gnosis',
};

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchCoinDetails(coingeckoId) {
  const url = `https://pro-api.coingecko.com/api/v3/coins/${coingeckoId}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`;
  
  const res = await fetch(url, {
    headers: { 'x-cg-pro-api-key': COINGECKO_API_KEY }
  });
  
  if (res.status === 429) {
    console.log('  Rate limited, waiting 60s...');
    await sleep(60000);
    return fetchCoinDetails(coingeckoId);
  }
  
  if (!res.ok) {
    if (res.status === 404) return null;
    console.error(`  CoinGecko error ${res.status} for ${coingeckoId}`);
    return null;
  }
  
  return res.json();
}

async function main() {
  console.log('🔍 Checking database coverage...\n');
  
  // Get all live stablecoins with coingeckoId
  const allCoins = await client`
    SELECT id, ticker, name, "coingeckoId", blockchains, "contractAddresses"
    FROM "publicStablecoins"
    WHERE live = 1 AND "coingeckoId" IS NOT NULL AND "coingeckoId" != ''
    ORDER BY id
  `;
  
  console.log(`Total live stablecoins with CoinGecko ID: ${allCoins.length}`);
  
  const missingChains = allCoins.filter(c => !c.blockchains || c.blockchains === '' || c.blockchains === '[]');
  const missingContracts = allCoins.filter(c => !c.contractAddresses || c.contractAddresses === '' || c.contractAddresses === '[]');
  
  console.log(`Missing blockchains: ${missingChains.length}`);
  console.log(`Missing contractAddresses: ${missingContracts.length}`);
  
  // Coins that need enrichment (missing either field)
  const toEnrich = allCoins.filter(c => 
    !c.blockchains || c.blockchains === '' || c.blockchains === '[]' ||
    !c.contractAddresses || c.contractAddresses === '' || c.contractAddresses === '[]'
  );
  
  console.log(`\nCoins to enrich: ${toEnrich.length}`);
  
  if (toEnrich.length === 0) {
    console.log('✅ All coins already have chain and contract data!');
    await client.end();
    return;
  }
  
  let updated = 0;
  let failed = 0;
  
  for (let i = 0; i < toEnrich.length; i++) {
    const coin = toEnrich[i];
    console.log(`\n[${i + 1}/${toEnrich.length}] ${coin.ticker} (${coin.coingeckoId})`);
    
    try {
      const details = await fetchCoinDetails(coin.coingeckoId);
      
      if (!details) {
        console.log(`  ⚠️  Not found on CoinGecko`);
        failed++;
        continue;
      }
      
      // Extract platforms (blockchains + contract addresses)
      const platforms = details.platforms || {};
      const platformEntries = Object.entries(platforms).filter(([k, v]) => k && v);
      
      if (platformEntries.length === 0) {
        console.log(`  ⚠️  No platform data`);
        failed++;
        await sleep(300); // small delay between requests
        continue;
      }
      
      // Build blockchains array (canonical names)
      const blockchains = platformEntries
        .map(([platform]) => PLATFORM_MAP[platform] || platform)
        .filter(Boolean);
      
      // Build contractAddresses array: [{chain, address}]
      const contractAddresses = platformEntries
        .map(([platform, address]) => ({
          chain: PLATFORM_MAP[platform] || platform,
          address: address,
        }))
        .filter(c => c.address);
      
      console.log(`  ✅ Chains: ${blockchains.join(', ')}`);
      console.log(`  ✅ Contracts: ${contractAddresses.length} addresses`);
      
      // Update the database
      await client`
        UPDATE "publicStablecoins"
        SET 
          blockchains = ${JSON.stringify(blockchains)},
          "contractAddresses" = ${JSON.stringify(contractAddresses)},
          "updatedAt" = NOW()
        WHERE id = ${coin.id}
      `;
      
      updated++;
      
    } catch (err) {
      console.error(`  ❌ Error: ${err.message}`);
      failed++;
    }
    
    // Respect CoinGecko rate limits: ~30 req/min for pro API
    await sleep(2000);
  }
  
  console.log(`\n✅ Done! Updated: ${updated}, Failed/Skipped: ${failed}`);
  await client.end();
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

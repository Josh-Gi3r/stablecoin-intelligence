#!/usr/bin/env tsx
/**
 * Script to sync stablecoins data from DefiLlama + CoinGecko
 * Run with: pnpm tsx scripts/sync-stablecoins.ts
 */

import { syncStablecoinsData } from '../server/services/sync-stablecoins';

async function main() {
  console.log('Starting stablecoins data sync...');
  console.log('This will take 5-10 minutes due to API rate limiting.\n');
  
  try {
    const result = await syncStablecoinsData();
    
    console.log('\n✅ Sync completed successfully!');
    console.log(`Total stablecoins: ${result.total}`);
    console.log(`Inserted/Updated: ${result.inserted}`);
    console.log(`Skipped: ${result.skipped}`);
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Sync failed:', error);
    process.exit(1);
  }
}

main();

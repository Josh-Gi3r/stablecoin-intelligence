#!/usr/bin/env tsx
/**
 * CLI entry-point for the 516-stablecoin seed loader.
 *
 * Usage (anywhere POSTGRES_URL is set — Railway shell, local with .env, etc.):
 *
 *     pnpm run seed:stablecoins              # full upsert of all 516
 *     pnpm run seed:stablecoins -- --dry-run # parse seed but don't write
 *
 * The loader is idempotent — re-running on a populated DB just refreshes
 * volatile fields (price/marketCap/volume) on the existing rows.
 */

import { loadSeedStablecoins } from "./load-seed-stablecoins";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  try {
    const result = await loadSeedStablecoins({ dryRun });
    console.log("\n[seed-cli] result:", JSON.stringify(result, null, 2));
    process.exit(0);
  } catch (err) {
    console.error("[seed-cli] FAILED:", err);
    process.exit(1);
  }
}

main();

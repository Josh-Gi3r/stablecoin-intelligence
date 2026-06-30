/**
 * Retire ALL rows (not just the first) for tickers that are in the denylist.
 * The cleanup script uses ticker.toUpperCase() for override lookup but only
 * retires one row per pass if there are multiple rows with the same ticker.
 * This script does a second pass specifically targeting known-bad tickers
 * that still have live=1 rows.
 */
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { eq, inArray, sql } from 'drizzle-orm';
import { STABLECOIN_OVERRIDES } from '../../shared/stablecoin-overrides';
import { checkPatternExclusion } from '../../shared/stablecoin-pattern-exclusions';

async function main() {
  const db = getDb()!;

  // Get all live rows
  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));

  const toRetire: string[] = [];

  for (const row of rows) {
    const ticker = (row.ticker ?? '').toUpperCase();
    const override = STABLECOIN_OVERRIDES[ticker];
    const patternReject = checkPatternExclusion(row.name, ticker);

    if ((override && override.accept === false) || patternReject) {
      toRetire.push(row.id);
    }
  }

  if (toRetire.length === 0) {
    console.log('No rows to retire.');
    process.exit(0);
  }

  console.log(`Retiring ${toRetire.length} rows...`);

  // Batch update in chunks of 100
  const chunkSize = 100;
  let retired = 0;
  for (let i = 0; i < toRetire.length; i += chunkSize) {
    const chunk = toRetire.slice(i, i + chunkSize);
    await db
      .update(publicStablecoins)
      .set({ live: 0, updatedAt: new Date() })
      .where(inArray(publicStablecoins.id, chunk));
    retired += chunk.length;
  }

  console.log(`Done. Retired ${retired} rows.`);

  // Final count
  const [total] = await db
    .select({ count: sql<number>`count(*)` })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));
  console.log(`Total live stablecoins now: ${total.count}`);

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

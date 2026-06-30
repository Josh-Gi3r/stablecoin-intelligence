/**
 * Reactivation pass — the inverse of cleanup-excluded.
 *
 * When the inclusion policy widens (e.g. crypto-collateralised / algorithmic /
 * synthetic USD stablecoins are now IN), coins previously retired to live=0
 * won't reappear on their own. This pass re-flags live=1 for any retired row
 * that now PASSES every current exclusion gate — using the exact same
 * pattern / backing / override checks as cleanup-excluded, so the two are
 * always consistent and self-correcting.
 *
 * Safe to run repeatedly:
 *   - Only flips live=0 → live=1 for rows that pass ALL current gates
 *     (bridged/wrapper/commodity/dead-peg names stay excluded by pattern;
 *     governance/yield wrappers stay excluded by override).
 *   - Idempotent — once policy is settled this is a free no-op scan.
 *
 * Ordering note (scheduler): runs AFTER cleanup-excluded and BEFORE the
 * dedupe sweep. That way any duplicates it resurrects are immediately
 * re-collapsed by dedupe-stablecoins, so widening the policy can never
 * re-introduce the duplicate-row bug.
 */

import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import {
  checkPatternExclusion,
  checkBackingTypeExclusion,
} from '../../shared/stablecoin-pattern-exclusions';
import { STABLECOIN_OVERRIDES } from '../../shared/stablecoin-overrides';

export type ReactivateResult = {
  scanned: number;
  reactivated: number;
  durationMs: number;
  samples: { ticker: string; name: string | null }[];
};

export async function reactivateStablecoins(): Promise<ReactivateResult> {
  const startedAt = Date.now();
  const db = getDb();
  if (!db) throw new Error('[reactivate-stablecoins] database not available');

  // Only the retired rows are candidates.
  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      backingType: publicStablecoins.backingType,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 0));

  const result: ReactivateResult = {
    scanned: rows.length,
    reactivated: 0,
    durationMs: 0,
    samples: [],
  };

  for (const row of rows) {
    const ticker = (row.ticker ?? '').toUpperCase();

    // Must pass EVERY current exclusion gate to come back.
    if (checkPatternExclusion(row.name, ticker)) continue;
    if (checkBackingTypeExclusion(row.backingType)) continue;
    const override = STABLECOIN_OVERRIDES[ticker];
    if (override && override.accept === false) continue;

    await db
      .update(publicStablecoins)
      .set({ live: 1, updatedAt: new Date() })
      .where(eq(publicStablecoins.id, row.id));
    result.reactivated++;
    if (result.samples.length < 25) {
      result.samples.push({ ticker, name: row.name });
    }
  }

  result.durationMs = Date.now() - startedAt;
  console.log(
    `[reactivate-stablecoins] scanned=${result.scanned} ` +
      `reactivated=${result.reactivated} in ${result.durationMs}ms`,
  );
  return result;
}

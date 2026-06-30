/**
 * Cleanup pass: marks publicStablecoins rows as live=0 when they match
 * any pattern-based or override-based exclusion rule.
 *
 * Safe to run repeatedly. Only flips live=1 → live=0 for matching rows;
 * never touches non-matching rows or rows already at live=0. Returns
 * a summary of what was retired so the admin endpoint can show it.
 *
 * Triggered by:
 *   - adminSeed.cleanupExcluded tRPC mutation
 *   - CLI:  pnpm run cleanup:excluded
 */

import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { publicStablecoins } from "../../drizzle/schema";
import {
  checkPatternExclusion,
  checkBackingTypeExclusion,
} from "../../shared/stablecoin-pattern-exclusions";
import { STABLECOIN_OVERRIDES } from "../../shared/stablecoin-overrides";

export type CleanupResult = {
  scanned: number;
  retired: number;
  retiredByPattern: number;
  retiredByOverride: number;
  retiredByBackingType: number;
  durationMs: number;
  samples: { ticker: string; name: string | null; reason: string }[];
};

export async function cleanupExcludedStablecoins(): Promise<CleanupResult> {
  const startedAt = Date.now();
  const db = getDb();
  if (!db) throw new Error("[cleanup-excluded] database not available");

  // Pull only what we need to make a decision — keeps memory tiny even at
  // ~700 rows.
  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      backingType: publicStablecoins.backingType,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins);

  const result: CleanupResult = {
    scanned: rows.length,
    retired: 0,
    retiredByPattern: 0,
    retiredByOverride: 0,
    retiredByBackingType: 0,
    durationMs: 0,
    samples: [],
  };

  for (const row of rows) {
    const ticker = (row.ticker ?? "").toUpperCase();
    let reason: string | null = null;
    let kind: "pattern" | "override" | "backing" | null = null;

    const patternReject = checkPatternExclusion(row.name, ticker);
    const backingReject = checkBackingTypeExclusion(row.backingType);
    if (patternReject) {
      reason = patternReject;
      kind = "pattern";
    } else if (backingReject) {
      reason = backingReject;
      kind = "backing";
    } else {
      const override = STABLECOIN_OVERRIDES[ticker];
      if (override && override.accept === false) {
        reason = override.reason;
        kind = "override";
      }
    }

    if (!reason || !kind) continue;
    const bump = () => {
      result.retired++;
      if (kind === "pattern") result.retiredByPattern++;
      else if (kind === "backing") result.retiredByBackingType++;
      else result.retiredByOverride++;
    };
    if (row.live === 0) {
      // Already retired — still count it as a hit, but no write.
      bump();
      continue;
    }

    await db
      .update(publicStablecoins)
      .set({ live: 0, updatedAt: new Date() })
      .where(eq(publicStablecoins.id, row.id));

    bump();
    if (result.samples.length < 25) {
      result.samples.push({ ticker, name: row.name, reason });
    }
  }

  result.durationMs = Date.now() - startedAt;
  console.log(
    `[cleanup-excluded] scanned=${result.scanned} retired=${result.retired} ` +
      `(pattern=${result.retiredByPattern} backing=${result.retiredByBackingType} ` +
      `override=${result.retiredByOverride}) in ${result.durationMs}ms`,
  );
  return result;
}

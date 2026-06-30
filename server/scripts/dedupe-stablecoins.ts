/**
 * Dedupe pass: reconciles DUPLICATE on-chain-deployment rows at the data
 * layer so the DB itself stays honest (the read-side canonical merge in
 * server/routers/stablecoins.ts is defence-in-depth on top of this).
 *
 * `publicStablecoins` legitimately has many rows per asset (one per chain /
 * bridge deployment) and ingest historically left >1 of them at live=1 for
 * the same coin — that is the recurring "why is DAI/USDT here 4×" bug and the
 * inflated headline count. This pass groups every live=1 row by the SAME
 * canonical key the directory uses, keeps the SAME primary the directory
 * shows (shared variantPenaltyBy), and flips the rest to live=0.
 *
 * Safe to run repeatedly:
 *   - Non-destructive — never DELETEs; only flips live=1 → live=0.
 *   - Idempotent — once a group has one live row it becomes a no-op.
 *   - Reversible — the retired rows are still there at live=0.
 *
 * Genuinely different projects that share a ticker are NOT collapsed: they
 * fall into different canonical groups via TICKER_COLLISION_SPLITS. To handle
 * a new collision, register it there — never by weakening this pass.
 *
 * Triggered by: scheduler (boot, after cleanup-excluded).
 */

import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import {
  canonicalGroupId,
  variantPenaltyBy,
} from '../../shared/stablecoin-canonical';

export type DedupeResult = {
  scanned: number;
  groups: number;
  duplicateGroups: number;
  retired: number;
  durationMs: number;
  samples: {
    key: string;
    kept: string;
    retired: string[];
  }[];
};

export async function dedupeStablecoins(): Promise<DedupeResult> {
  const startedAt = Date.now();
  const db = getDb();
  if (!db) throw new Error('[dedupe-stablecoins] database not available');

  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      coingeckoId: publicStablecoins.coingeckoId,
      marketCap: publicStablecoins.marketCap,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins);

  // Group ONLY the live=1 rows by canonical key — retired rows are already
  // out of the directory and out of the count.
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    if ((r.live ?? 0) !== 1) continue;
    const key = canonicalGroupId(r.ticker ?? '', r.coingeckoId);
    if (!key) continue;
    const arr = groups.get(key);
    if (arr) arr.push(r);
    else groups.set(key, [r]);
  }

  const result: DedupeResult = {
    scanned: rows.length,
    groups: groups.size,
    duplicateGroups: 0,
    retired: 0,
    durationMs: 0,
    samples: [],
  };

  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    result.duplicateGroups++;

    // Same ranking as the directory: least variant-looking name, then the
    // hyphen-free coingeckoId, then highest market cap. group[0] = keeper.
    const ranked = [...group].sort((a, b) => {
      const pd =
        variantPenaltyBy(a.name ?? '', a.coingeckoId ?? '', a.ticker ?? '') -
        variantPenaltyBy(b.name ?? '', b.coingeckoId ?? '', b.ticker ?? '');
      if (pd !== 0) return pd;
      return (Number(b.marketCap) || 0) - (Number(a.marketCap) || 0);
    });
    const keeper = ranked[0];
    const losers = ranked.slice(1);

    for (const loser of losers) {
      await db
        .update(publicStablecoins)
        .set({ live: 0, updatedAt: new Date() })
        .where(eq(publicStablecoins.id, loser.id));
      result.retired++;
    }

    if (result.samples.length < 25) {
      result.samples.push({
        key,
        kept: `${keeper.ticker} (${keeper.id})`,
        retired: losers.map((l) => `${l.ticker} (${l.id})`),
      });
    }
  }

  result.durationMs = Date.now() - startedAt;
  console.log(
    `[dedupe-stablecoins] scanned=${result.scanned} groups=${result.groups} ` +
      `dupGroups=${result.duplicateGroups} retired=${result.retired} ` +
      `in ${result.durationMs}ms`,
  );
  return result;
}

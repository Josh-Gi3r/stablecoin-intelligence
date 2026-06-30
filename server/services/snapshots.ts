/**
 * Snapshot cache layer.
 *
 * Three tiers, layered cheapest → most expensive:
 *   1. Process-memory map (fastest, lost on restart)
 *   2. DB-backed `pageSnapshots` row (survives restarts, ~50ms reads)
 *   3. The real fetcher (CoinGecko, Apify, Bitquery, …)
 *
 * Every request returns whatever is already cached and *never* blocks on
 * upstream APIs once a snapshot has been established. If the snapshot is
 * older than its TTL we kick off an async refresh in the background while
 * still serving the stale value to the current caller. Concurrent callers
 * for the same key dedupe to a single refresh.
 *
 * First-ever request for a key (no snapshot anywhere) is the only path that
 * blocks on the fetcher. After that, every cold start, every reload, every
 * extra browser tab gets the persisted snapshot instantly.
 */

import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { pageSnapshots } from '../../drizzle/schema';

type Entry<T> = {
  data: T;
  updatedAt: number; // epoch ms
};

const mem = new Map<string, Entry<any>>();
const inflight = new Map<string, Promise<unknown>>();

/**
 * Read+refresh a snapshot. Always returns immediately if any cached copy
 * exists. Fires `fetcher` in the background when the cached copy is older
 * than `ttlMs`.
 */
export async function snapshotQuery<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const now = Date.now();

  // 1. process-memory hit
  const hot = mem.get(key) as Entry<T> | undefined;
  if (hot) {
    if (now - hot.updatedAt > ttlMs) kickoffRefresh(key, fetcher);
    return hot.data;
  }

  // 2. DB-backed snapshot
  const db = (() => { try { return getDb(); } catch { return null; } })();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(pageSnapshots)
        .where(eq(pageSnapshots.key, key))
        .limit(1);
      if (rows.length > 0) {
        const row = rows[0];
        const entry: Entry<T> = {
          data: row.data as T,
          updatedAt: (row.updatedAt as Date).getTime(),
        };
        mem.set(key, entry);
        if (now - entry.updatedAt > ttlMs) kickoffRefresh(key, fetcher);
        return entry.data;
      }
    } catch (err) {
      console.warn(`[snapshots] read failed for ${key}:`, (err as Error).message);
    }
  }

  // 3. cold path — first time we see this key. Block, store, return.
  return runRefresh(key, fetcher);
}

/** Force a refresh and wait for it. Used for boot warming. */
export function refreshSnapshot<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  return runRefresh(key, fetcher);
}

function kickoffRefresh<T>(key: string, fetcher: () => Promise<T>): void {
  if (inflight.has(key)) return;
  runRefresh(key, fetcher).catch((err) => {
    console.warn(`[snapshots] background refresh failed for ${key}:`, (err as Error).message);
  });
}

async function runRefresh<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const p = (async () => {
    try {
      const fresh = await fetcher();
      mem.set(key, { data: fresh, updatedAt: Date.now() });
      try {
        const db = getDb();
        if (db) {
          await db
            .insert(pageSnapshots)
            .values({ key, data: fresh as any, updatedAt: new Date() })
            .onConflictDoUpdate({
              target: pageSnapshots.key,
              set: { data: fresh as any, updatedAt: new Date() },
            });
        }
      } catch (err) {
        console.warn(`[snapshots] DB write failed for ${key}:`, (err as Error).message);
      }
      return fresh;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, p);
  return p;
}

/**
 * Boot-time warming. Fires a refresh for each key without blocking startup.
 * Anything that finishes before the first visitor hits the server gets served
 * instantly; the rest still benefits from the persisted snapshot.
 */
export function warmSnapshots(refreshers: { key: string; fn: () => Promise<unknown> }[]): void {
  for (const { key, fn } of refreshers) {
    runRefresh(key, fn).catch((err) => {
      console.warn(`[snapshots] warm failed for ${key}:`, (err as Error).message);
    });
  }
}

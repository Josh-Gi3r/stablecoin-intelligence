/**
 * Upstream catalogue sync — pulls the upstream API's curated /market catalogue
 * into publicStablecoins as Stablecoin Intelligence's catalogue + market-data source.
 *
 * Philosophy: the upstream already curates its list, so we TRUST it rather than
 * re-run each coin through the CoinGecko/DeFiLlama classifier. Stablecoin
 * Intelligence's own `accept:false` overrides still win.
 *
 * SAFE BY DESIGN:
 *  - Additive: inserts coins Stablecoin Intelligence doesn't have, refreshes market data on the
 *    ones it does. Matched by the CANONICAL GROUP key (coingecko_id-aware, via
 *    the shared canonicalGroupId) — NOT bare ticker.
 *  - Idempotent: new rows get a DETERMINISTIC id (upstream-<cg_id|slug|ticker>),
 *    so re-runs update instead of inserting duplicates.
 *  - Non-destructive: NEVER deletes, and on UPDATE deliberately does NOT touch
 *    `live` — so coins retired stay retired.
 *  - Gated on STABLECOIN_API_KEY + STABLECOIN_API_BASE_URL (no-ops without them).
 *  - dryRun: { dryRun:true } computes every decision and returns them WITHOUT
 *    writing — run this first and eyeball the diff before a real sync.
 *
 * NOT wired into the scheduler by default. Trigger a dry run, then a real run,
 * deliberately (admin/script) and verify the diff before scheduling.
 */
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { fetchAllUpstreamMarket, isUpstreamConfigured, type UpstreamMarketCoin } from './upstream-market';
import { STABLECOIN_OVERRIDES } from '../../shared/stablecoin-overrides';
import { canonicalGroupId } from '../../shared/stablecoin-canonical';

export type UpstreamSyncDecision = 'insert' | 'update' | 'skip-rejected';

/**
 * Pure decision (unit-tested): insert, update, or skip an upstream coin.
 * The upstream's curation is trusted, but Stablecoin Intelligence's `accept:false`
 * overrides take precedence.
 */
export function decideUpstreamCoin(ticker: string, exists: boolean): UpstreamSyncDecision {
  const t = (ticker || '').toUpperCase().trim();
  if (!t) return 'skip-rejected';
  const ov = STABLECOIN_OVERRIDES[t];
  if (ov && ov.accept === false) return 'skip-rejected';
  return exists ? 'update' : 'insert';
}

/**
 * Deterministic Stablecoin Intelligence row id for an upstream coin — stable across syncs
 * (by coingecko_id, else upstream slug, else ticker) so re-runs update the same
 * row instead of inserting a duplicate.
 */
export function upstreamRowId(coin: UpstreamMarketCoin): string {
  const base = (coin.coingecko_id || coin.slug || coin.ticker || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `upstream-${base || 'unknown'}`;
}

const str = (n: number | null | undefined): string | null =>
  n == null || !Number.isFinite(n) ? null : String(n);

/** The market-data columns (all varchar) shared by insert + update. */
function marketValues(coin: UpstreamMarketCoin) {
  return {
    price: str(coin.current_price),
    marketCap: str(coin.market_cap),
    volume24h: str(coin.total_volume),
    change24h: str(coin.price_change_percentage_24h),
    priceChange24h: str(coin.price_change_24h),
    circulatingSupply: str(coin.circulating_supply),
    totalSupply: str(coin.total_supply),
  };
}

export interface UpstreamSyncDecisionRow {
  ticker: string;
  coingeckoId: string | null;
  slug: string | null;
  decision: UpstreamSyncDecision;
  /** How an existing row was matched (null when it would be a fresh insert). */
  matchedBy: 'canonical' | 'upstream-id' | null;
}

export interface UpstreamCatalogueSyncSummary {
  configured: boolean;
  dryRun: boolean;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
  updatedAt: string;
  /** Per-coin decisions — only populated on a dry run, for diff review. */
  decisions?: UpstreamSyncDecisionRow[];
}

export async function syncUpstreamCatalogue(
  opts: { dryRun?: boolean; marketOnly?: boolean } = {},
): Promise<UpstreamCatalogueSyncSummary> {
  const dryRun = !!opts.dryRun;
  // marketOnly: skip inserts — only refresh market data on coins already in
  // the catalogue. Used by the scheduler so the fast sync stays additive-safe.
  const marketOnly = !!opts.marketOnly;
  const out: UpstreamCatalogueSyncSummary = {
    configured: isUpstreamConfigured(),
    dryRun,
    fetched: 0, inserted: 0, updated: 0, skipped: 0, errors: 0,
    updatedAt: new Date().toISOString(),
  };
  if (!out.configured) {
    console.warn('[upstream-catalogue] STABLECOIN_API_KEY or STABLECOIN_API_BASE_URL not set — skipping');
    return out;
  }
  const db = getDb();
  if (!db) {
    console.error('[upstream-catalogue] no db');
    return out;
  }

  const coins = await fetchAllUpstreamMarket();
  out.fetched = coins.length;
  if (coins.length === 0) {
    console.warn('[upstream-catalogue] upstream returned 0 coins — leaving catalogue untouched');
    return out;
  }

  // Index existing rows by their CANONICAL group key (coingecko_id-aware) so a
  // multi-project ticker resolves to the RIGHT project. `idSet` lets re-runs
  // find rows this sync inserted before (deterministic upstream-* ids).
  const existing = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      coingeckoId: publicStablecoins.coingeckoId,
    })
    .from(publicStablecoins);
  const idByCanonical = new Map<string, string>();
  const idSet = new Set<string>();
  for (const r of existing) {
    const k = canonicalGroupId(r.ticker || '', r.coingeckoId);
    if (k && !idByCanonical.has(k)) idByCanonical.set(k, r.id);
    if (r.id) idSet.add(r.id);
  }

  const now = new Date();
  const decisions: UpstreamSyncDecisionRow[] = [];
  for (const coin of coins) {
    try {
      const t = (coin.ticker || '').toUpperCase().trim();
      const upstreamKey = canonicalGroupId(coin.ticker || '', coin.coingecko_id);
      const rowId = upstreamRowId(coin);

      // Match priority: canonical group key (coingecko_id-aware) → a row this
      // sync inserted before (deterministic id). NEVER bare ticker.
      let id = upstreamKey ? idByCanonical.get(upstreamKey) : undefined;
      let matchedBy: 'canonical' | 'upstream-id' | null = id ? 'canonical' : null;
      if (!id && idSet.has(rowId)) { id = rowId; matchedBy = 'upstream-id'; }

      const decision = decideUpstreamCoin(t, !!id);

      if (dryRun) {
        decisions.push({ ticker: t, coingeckoId: coin.coingecko_id || null, slug: coin.slug || null, decision, matchedBy });
        if (decision === 'skip-rejected') out.skipped++;
        else if (decision === 'update') out.updated++;
        else out.inserted++;
        continue;
      }

      if (decision === 'skip-rejected') {
        out.skipped++;
        continue;
      }
      // In marketOnly mode, skip inserts — only refresh existing matched rows.
      if (marketOnly && decision === 'insert') {
        out.skipped++;
        continue;
      }
      const mv = marketValues(coin);
      if (decision === 'update' && id) {
        // Refresh market data + name/image/cg-id only. Deliberately NOT `live`.
        await db
          .update(publicStablecoins)
          .set({
            ...mv,
            name: coin.name || undefined,
            image: coin.image || undefined,
            coingeckoId: coin.coingecko_id || undefined,
            updatedAt: now,
          } as any)
          .where(eq(publicStablecoins.id, id));
        out.updated++;
      } else {
        await db.insert(publicStablecoins).values({
          id: rowId,
          ticker: t,
          name: coin.name || t,
          coingeckoId: coin.coingecko_id || null,
          image: coin.image || null,
          ...mv,
          live: 1,
          createdAt: now,
          updatedAt: now,
        } as any);
        out.inserted++;
      }
    } catch (err) {
      out.errors++;
      console.warn(`[upstream-catalogue] ${coin.ticker} upsert failed:`, (err as Error).message);
    }
  }

  out.updatedAt = new Date().toISOString();
  if (dryRun) out.decisions = decisions;
  console.log(
    `[upstream-catalogue] ${dryRun ? 'DRY-RUN ' : ''}done: +${out.inserted} new, ${out.updated} refreshed, ${out.skipped} skipped, ${out.errors} errors (of ${out.fetched} from upstream)`,
  );
  return out;
}

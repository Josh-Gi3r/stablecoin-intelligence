/**
 * Catalogue sync — the dynamic ingestion pipeline.
 *
 * Replaces the deleted "auto-discover anything CoinGecko lists" loop with
 * a classifier-gated catalogue. Runs every fast sync (every 15 min):
 *
 *   1. Fetch the full CoinGecko + DefiLlama stablecoin catalogues
 *   2. Build candidate (cg, llama) pairs, matched by gecko_id / symbol
 *   3. Run each through the classifier
 *   4. Apply decisions to the DB:
 *        - accepted + already in DB → UPDATE classifierResult + live=1
 *        - accepted + not in DB     → INSERT a new row, live=1
 *        - rejected + in DB         → UPDATE live=0 (don't delete; keep history)
 *        - rejected + not in DB     → no-op
 *   5. Sweep: any live=1 row whose classifier hasn't checked in 7+ days
 *      gets flipped to live=0 (handles upstream drops cleanly).
 *
 * The whole thing is idempotent and non-destructive. Running it 1000x in
 * a row leaves the DB in the same state.
 *
 * The last-run summary is held in memory for /api/admin/catalogue-diff so
 * a human can spot misclassifications and add overrides.
 */

import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { fetchCoinGeckoStablecoinCatalogue, type CoinGeckoMarketData } from './coingecko';
import { fetchDefillamaStablecoins, type DefillamaStablecoin } from './defillama';
import { classify, classifyMany, type ClassifierResult } from './classifier';
import { canonicalGroupId, variantPenaltyBy } from '../../shared/stablecoin-canonical';
import { randomUUID } from 'crypto';

// Number of days a live=1 row can go without being re-classified before
// we retire it. Handles both deliberate removals from upstream catalogues
// (genuine delisting) and our own classifier rule changes.
const STALE_CLASSIFICATION_DAYS = 7;

export type CatalogueDiffEntry = {
  ticker: string;
  decision: 'inserted' | 'updated-live' | 'retired' | 'rejected-skip';
  result: ClassifierResult;
};

export type CatalogueSyncSummary = {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  candidates: number;
  inserted: number;
  updatedLive: number;
  retired: number;
  rejectedSkipped: number;
  staleRetired: number;
  errors: number;
  // The last decision per ticker — handy for /api/admin/catalogue-diff.
  decisions: CatalogueDiffEntry[];
};

let _lastSummary: CatalogueSyncSummary | null = null;

export function getLastCatalogueSyncSummary(): CatalogueSyncSummary | null {
  return _lastSummary;
}

/**
 * Build the candidate input for the classifier by joining CoinGecko +
 * DefiLlama catalogues. Match strategy:
 *
 *   1. DefiLlama gecko_id → exact match against CoinGecko id
 *   2. Otherwise, uppercase ticker match
 *
 * Any DefiLlama entry without a CoinGecko peer still makes it through —
 * the classifier handles missing-CG cases by using DefiLlama's own data.
 * Any CoinGecko entry without a DefiLlama peer is generally NOT classified
 * because pegMechanism comes from DefiLlama and we'd have to guess.
 */
export function buildCandidates(
  cg: CoinGeckoMarketData[],
  llama: DefillamaStablecoin[],
): Array<{ cg?: CoinGeckoMarketData; llama?: DefillamaStablecoin }> {
  const raw: Array<{ cg?: CoinGeckoMarketData; llama?: DefillamaStablecoin }> = [];
  const consumedCg = new Set<string>();

  for (const l of llama) {
    let match: CoinGeckoMarketData | undefined;
    if (l.gecko_id) {
      match = cg.find(c => c.id === l.gecko_id);
    }
    if (!match) {
      match = cg.find(c => c.symbol?.toUpperCase() === l.symbol?.toUpperCase());
    }
    if (match) consumedCg.add(match.id);
    raw.push({ llama: l, cg: match });
  }

  // CG-only candidates (no DefiLlama peer). These will almost always reject
  // for "no backing mechanism reported" but we include them so the diff
  // surfaces what we're missing — useful for spotting newly-launched coins
  // DefiLlama hasn't indexed yet.
  for (const c of cg) {
    if (consumedCg.has(c.id)) continue;
    raw.push({ cg: c });
  }

  // ── Canonical de-ambiguation ───────────────────────────────────────────
  // Upstreams list every chain deployment as its own entry (Tether +
  // Osmosis allUSDT + Map Bridged USDT + 10 other bridged USDTs, all with
  // symbol=USDT). Without de-ambiguation, the classifier runs on each one,
  // produces N decisions all keyed to the same canonical group ("USDT"),
  // and the UPDATE pass blindly overwrites the canonical DB row N times —
  // last one wins, and "last" is non-deterministic. Result was USDT's
  // coingeckoId getting rewritten to "osmosis-allusdt" with a $625K mcap.
  //
  // Group all candidates by canonical key (same key the read merge +
  // dedupe sweep use). Within each group, pick the row with the lowest
  // variantPenaltyBy — that's the canonical parent. Variants are skipped
  // entirely this cycle; the stale-classifier sweep + dedupe-stablecoins
  // handle their eventual retirement.
  const groups = new Map<string, typeof raw>();
  for (const c of raw) {
    const symbol = (c.llama?.symbol ?? c.cg?.symbol ?? '').toUpperCase();
    const cgId = c.cg?.id ?? c.llama?.gecko_id ?? null;
    const key = canonicalGroupId(symbol, cgId);
    if (!key) continue;
    const arr = groups.get(key);
    if (arr) arr.push(c);
    else groups.set(key, [c]);
  }

  const candidates: typeof raw = [];
  let collapsed = 0;
  for (const group of groups.values()) {
    if (group.length > 1) collapsed += group.length - 1;
    const ranked = [...group].sort((a, b) => {
      const aName = a.cg?.name ?? a.llama?.name ?? '';
      const bName = b.cg?.name ?? b.llama?.name ?? '';
      const aCgId = a.cg?.id ?? a.llama?.gecko_id ?? '';
      const bCgId = b.cg?.id ?? b.llama?.gecko_id ?? '';
      const aSym = (a.llama?.symbol ?? a.cg?.symbol ?? '').toUpperCase();
      const bSym = (b.llama?.symbol ?? b.cg?.symbol ?? '').toUpperCase();
      return variantPenaltyBy(aName, aCgId, aSym) - variantPenaltyBy(bName, bCgId, bSym);
    });
    candidates.push(ranked[0]);
  }
  if (collapsed > 0) {
    console.log(`[CatalogueSync] collapsed ${collapsed} variant candidates into their canonical parents`);
  }
  return candidates;
}

/**
 * Run one pass of the catalogue sync. Safe to call as often as you like —
 * idempotent and non-destructive.
 */
export async function runCatalogueSync(): Promise<CatalogueSyncSummary> {
  const logPrefix = '[CatalogueSync]';
  const startedAt = new Date();
  const startMs = Date.now();
  console.log(`${logPrefix} starting...`);

  const db = getDb();
  if (!db) {
    console.warn(`${logPrefix} DB unavailable — aborting`);
    const summary: CatalogueSyncSummary = {
      startedAt: startedAt.toISOString(),
      finishedAt: startedAt.toISOString(),
      durationMs: 0,
      candidates: 0, inserted: 0, updatedLive: 0, retired: 0,
      rejectedSkipped: 0, staleRetired: 0, errors: 1,
      decisions: [],
    };
    _lastSummary = summary;
    return summary;
  }

  // Pull both upstreams in parallel. If either fails we still want to run
  // — DefiLlama-only or CoinGecko-only is fine for some coverage.
  let cgCoins: CoinGeckoMarketData[] = [];
  let llamaCoins: DefillamaStablecoin[] = [];
  const upstreamResults = await Promise.allSettled([
    fetchCoinGeckoStablecoinCatalogue(),
    fetchDefillamaStablecoins(),
  ]);
  if (upstreamResults[0].status === 'fulfilled') {
    cgCoins = upstreamResults[0].value;
  } else {
    console.warn(`${logPrefix} CoinGecko fetch failed:`, upstreamResults[0].reason);
  }
  if (upstreamResults[1].status === 'fulfilled') {
    llamaCoins = upstreamResults[1].value;
  } else {
    console.warn(`${logPrefix} DefiLlama fetch failed:`, upstreamResults[1].reason);
  }

  if (cgCoins.length === 0 && llamaCoins.length === 0) {
    console.warn(`${logPrefix} both upstreams unreachable — leaving DB untouched`);
    const summary: CatalogueSyncSummary = {
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      candidates: 0, inserted: 0, updatedLive: 0, retired: 0,
      rejectedSkipped: 0, staleRetired: 0, errors: 2,
      decisions: [],
    };
    _lastSummary = summary;
    return summary;
  }

  const candidates = buildCandidates(cgCoins, llamaCoins);
  const decisions = classifyMany(candidates);
  console.log(`${logPrefix} ${candidates.length} candidates classified (CG=${cgCoins.length}, DL=${llamaCoins.length})`);

  // Pre-fetch the existing live=1 rows so we can decide insert vs update
  // without one round-trip per coin.
  // Key existing rows by the CANONICAL group (shared with the directory merge
  // + dedupe sweep), NOT by bare ticker. The old ticker map kept one entry
  // per ticker (last-wins), so when the DB already held >1 row for an asset
  // it updated one and left the duplicate live=1 forever — the recurring
  // duplicate-row bug. Now we track the canonical primary AND its duplicates
  // so this authoritative pass reconciles them every cycle.
  const existingRows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      coingeckoId: publicStablecoins.coingeckoId,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins);
  const byGroup = new Map<
    string,
    { id: string; live: number | null; dupeIds: string[]; dupeCgIds: Record<string, string> }
  >();
  {
    const grouped = new Map<string, typeof existingRows>();
    for (const r of existingRows) {
      const key = canonicalGroupId(r.ticker ?? '', r.coingeckoId);
      if (!key) continue;
      const arr = grouped.get(key);
      if (arr) arr.push(r);
      else grouped.set(key, [r]);
    }
    for (const [key, group] of grouped) {
      const ranked = [...group].sort(
        (a, b) =>
          variantPenaltyBy(a.name ?? '', a.coingeckoId ?? '', a.ticker ?? '') -
          variantPenaltyBy(b.name ?? '', b.coingeckoId ?? '', b.ticker ?? ''),
      );
      const primary = ranked[0];
      const dupes = ranked.slice(1);
      const dupeCgIds: Record<string, string> = {};
      for (const d of dupes) dupeCgIds[d.id] = (d.coingeckoId ?? '').toLowerCase();
      byGroup.set(key, {
        id: primary.id,
        live: primary.live ?? 0,
        dupeIds: dupes.map((r) => r.id),
        dupeCgIds,
      });
    }
  }
  const lookup = (ticker: string, cgId?: string | null) =>
    byGroup.get(canonicalGroupId(ticker, cgId));

  const summary: CatalogueSyncSummary = {
    startedAt: startedAt.toISOString(),
    finishedAt: '',
    durationMs: 0,
    candidates: candidates.length,
    inserted: 0,
    updatedLive: 0,
    retired: 0,
    rejectedSkipped: 0,
    staleRetired: 0,
    errors: 0,
    decisions: [],
  };

  // Process every decision serially so each UPDATE/INSERT can commit cleanly
  // and any error on one coin doesn't take down the whole batch.
  const checkedAt = new Date();
  for (const result of decisions) {
    if (!result.ticker) {
      // Defensive — buildCandidates skips no-symbol entries but the
      // classifier returns ticker:'' if neither source has one. Drop silently.
      continue;
    }

    const existing = lookup(result.ticker, result.coingeckoId);

    try {
      if (result.accept) {
        if (existing) {
          await db
            .update(publicStablecoins)
            .set({
              live: 1,
              classifierResult: JSON.stringify(result),
              classifierCheckedAt: checkedAt,
              updatedAt: checkedAt,
              ...(result.coingeckoId ? { coingeckoId: result.coingeckoId } : {}),
              ...(result.defillamaId ? { defillamaId: result.defillamaId } : {}),
              ...(result.pegCurrency ? { pegCurrency: result.pegCurrency } : {}),
              ...(result.backingType !== 'UNKNOWN' ? { backingType: result.backingType } : {}),
            })
            .where(eq(publicStablecoins.id, existing.id));
          summary.updatedLive++;
          summary.decisions.push({ ticker: result.ticker, decision: 'updated-live', result });
          // 2026-05-26: previously this loop retired EVERY other live=1
          // row sharing the same canonical group key. That destroyed
          // legitimate different projects whose tickers collide (Falcon
          // USD vs Aster USDF — both USDF, $1.7B and $117M; Mountain
          // Protocol USDM vs MegaUSD; PYUSD's sibling rows; etc.) — 516
          // such wrongful retirements in one prod sync hour. The canonical
          // group key collapses both chain variants AND ticker collisions,
          // so it is the wrong test for "is this the same asset". Now we
          // ONLY retire dupes whose coingeckoId matches the primary's
          // (true chain-variant duplicates of one asset). Different-cgId
          // siblings stay live=1 and are logged so a maintainer can
          // register them in TICKER_COLLISION_SPLITS for proper split
          // display. Non-destructive by default.
          const primaryCgId = (result.coingeckoId || '').toLowerCase();
          const dupesToRetire: string[] = [];
          const dupesToKeep: string[] = [];
          for (const dupeId of existing.dupeIds) {
            const dupeCgId = (existing.dupeCgIds[dupeId] || '').toLowerCase();
            if (primaryCgId && dupeCgId && dupeCgId === primaryCgId) {
              dupesToRetire.push(dupeId);
            } else {
              dupesToKeep.push(dupeId);
            }
          }
          for (const dupeId of dupesToRetire) {
            await db
              .update(publicStablecoins)
              .set({ live: 0, updatedAt: checkedAt })
              .where(eq(publicStablecoins.id, dupeId));
            summary.retired++;
          }
          if (dupesToKeep.length > 0) {
            console.log(`${logPrefix} ticker '${result.ticker}' (primary cgId=${primaryCgId || 'null'}): ${dupesToKeep.length} sibling row(s) with different cgId kept live=1 — register in TICKER_COLLISION_SPLITS if these are separate projects`);
          }
          existing.dupeIds = [];
        } else {
          // New row — insert with minimum required fields. The fast market-data
          // sync (running in the same scheduler tick) will populate price /
          // marketCap / sparkline on its next pass.
          await db.insert(publicStablecoins).values({
            id: `cs-${result.ticker.toLowerCase()}-${randomUUID().slice(0, 8)}`,
            name: result.ticker, // Will be enriched by slow static sync
            ticker: result.ticker,
            coingeckoId: result.coingeckoId,
            defillamaId: result.defillamaId,
            pegCurrency: result.pegCurrency,
            backingType: result.backingType === 'UNKNOWN' ? null : result.backingType,
            marketCap: result.marketCap != null ? String(result.marketCap) : null,
            live: 1,
            classifierResult: JSON.stringify(result),
            classifierCheckedAt: checkedAt,
            createdAt: checkedAt,
            updatedAt: checkedAt,
          } as any);
          summary.inserted++;
          summary.decisions.push({ ticker: result.ticker, decision: 'inserted', result });
        }
      } else {
        // Rejected
        if (existing && existing.live === 1) {
          await db
            .update(publicStablecoins)
            .set({
              live: 0,
              classifierResult: JSON.stringify(result),
              classifierCheckedAt: checkedAt,
              updatedAt: checkedAt,
            })
            .where(eq(publicStablecoins.id, existing.id));
          summary.retired++;
          summary.decisions.push({ ticker: result.ticker, decision: 'retired', result });
        } else if (existing) {
          // Already live=0; just refresh the classifierCheckedAt so the
          // stale sweep doesn't pick this row up.
          await db
            .update(publicStablecoins)
            .set({
              classifierResult: JSON.stringify(result),
              classifierCheckedAt: checkedAt,
            })
            .where(eq(publicStablecoins.id, existing.id));
          summary.rejectedSkipped++;
          summary.decisions.push({ ticker: result.ticker, decision: 'rejected-skip', result });
        } else {
          // Not in DB and rejected — no-op. Don't record in decisions to
          // keep the diff under control; the upstream catalogues have
          // thousands of entries we never accept.
        }
      }
    } catch (err) {
      console.error(`${logPrefix} ${result.ticker} failed:`, (err as Error).message);
      summary.errors++;
    }
  }

  // ── Stale-row sweep ────────────────────────────────────────────────────
  // Any live=1 row whose classifier HAS checked it before but the check is
  // 7+ days old indicates the coin has dropped off both upstream catalogues.
  // Flip those to live=0 so the directory stays honest.
  //
  // CRITICAL: NULL classifierCheckedAt means "never classified" — these are
  // manual-priceSource rows (xlsx-curated regional / MiCAR stables that
  // don't exist in CG/DefiLlama) and freshly-flipped recovery rows. They
  // MUST NOT be swept; that would silently retire every manually-curated
  // entry on the very next catalogue-sync run (12h cadence).
  //
  // Prior behaviour `IS NULL OR < cutoff` is the bug: it retired 78+ rows
  // recovered via /tmp/stablecoinintel_recover.mjs between sessions because the
  // recovery script (correctly) cleared stale classifierResult to force
  // re-evaluation, leaving classifierCheckedAt as NULL.
  try {
    // Pass ISO strings, not Date objects — postgres rejects Date.toString()
    // format when postgres.js serializes raw Date params in sql`` templates.
    const cutoff = new Date(Date.now() - STALE_CLASSIFICATION_DAYS * 86400_000).toISOString();
    const updatedAtIso = checkedAt.toISOString();
    const staleResult = await db.execute(sql`
      UPDATE "publicStablecoins"
        SET "live" = 0,
            "updatedAt" = ${updatedAtIso}::timestamptz
      WHERE "live" = 1
        AND "classifierCheckedAt" IS NOT NULL
        AND "classifierCheckedAt" < ${cutoff}::timestamptz
    `);
    summary.staleRetired = (staleResult as any).rowCount ?? 0;
    if (summary.staleRetired > 0) {
      console.log(`${logPrefix} stale sweep retired ${summary.staleRetired} rows (classifier check older than ${STALE_CLASSIFICATION_DAYS}d)`);
    }
  } catch (err) {
    console.error(`${logPrefix} stale sweep failed:`, (err as Error).message);
    summary.errors++;
  }

  summary.finishedAt = new Date().toISOString();
  summary.durationMs = Date.now() - startMs;
  console.log(
    `${logPrefix} done: candidates=${summary.candidates}, inserted=${summary.inserted}, ` +
    `updated=${summary.updatedLive}, retired=${summary.retired}, ` +
    `rejected-skip=${summary.rejectedSkipped}, stale=${summary.staleRetired}, ` +
    `errors=${summary.errors}, took=${summary.durationMs}ms`,
  );

  _lastSummary = summary;
  return summary;
}

// One-shot, public: run the classifier against current upstream data without
// touching the DB. Useful for testing what the next sync would do.
export async function dryRunClassification(): Promise<{
  fetchedAt: string;
  cgCount: number;
  llamaCount: number;
  candidateCount: number;
  results: ClassifierResult[];
}> {
  const [cg, llama] = await Promise.all([
    fetchCoinGeckoStablecoinCatalogue(),
    fetchDefillamaStablecoins(),
  ]);
  const candidates = buildCandidates(cg, llama);
  const results = candidates.map(c => classify(c));
  return {
    fetchedAt: new Date().toISOString(),
    cgCount: cg.length,
    llamaCount: llama.length,
    candidateCount: candidates.length,
    results,
  };
}

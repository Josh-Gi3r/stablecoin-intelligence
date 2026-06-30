/**
 * Upstream API enrichment job.
 *
 * Cadence: every 7 days alongside the existing slow sync.
 * Purpose: COALESCE-fill NULL fields on our `live=1` rows from the upstream
 *          API's richer metadata. Never overwrites existing data.
 *
 * Fields backfilled (upstream → our schema):
 *   - peg_currency  → pegCurrency
 *   - backing_type  → backingType
 *   - continent     → continent
 *   - blockchains[] → blockchains (JSON array)
 *   - description   → description
 *   - platforms{}   → contractAddresses (JSON object — {chain: address})
 *   - image         → image
 *   - links.homepage → website
 *   - links.twitter  → twitterUrl
 *   - links.telegram → telegramUrl
 *
 * What we do NOT touch from upstream:
 *   - market_cap / current_price / volume — the fast sync owns these
 *   - regulatory_status — xlsx curation is the source of truth
 *   - reserves data — not returned by the upstream
 *
 * Failure mode: API key invalid or 404 on a ticker → log + skip,
 * don't fail the whole run. Other coins still get enriched.
 *
 * Configure STABLECOIN_API_BASE_URL and STABLECOIN_API_KEY to enable.
 * When either is unset this module no-ops silently.
 */
import { and, eq, isNull, or } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';

const UPSTREAM_BASE = process.env.STABLECOIN_API_BASE_URL || '';
const UPSTREAM_KEY  = process.env.STABLECOIN_API_KEY || '';
const USER_AGENT = 'stablecoinintel-upstream-enrichment/1.0';

type UpstreamCoinResponse = {
  ticker: string;
  name?: string;
  slug?: string;
  peg_currency?: string | null;
  backing_type?: string | null;
  continent?: string | null;
  blockchains?: string[] | null;
  platforms?: Record<string, string> | null;
  links?: { homepage?: string | null; twitter?: string | null; telegram?: string | null } | null;
  description?: string | null;
  image?: string | null;
  issuer?: string | null;
  coingecko_id?: string | null;
};

async function fetchUpstreamCoin(ticker: string): Promise<UpstreamCoinResponse | null> {
  if (!UPSTREAM_KEY || !UPSTREAM_BASE) return null;
  try {
    const r = await fetch(`${UPSTREAM_BASE}/coins/${encodeURIComponent(ticker)}`, {
      headers: {
        'Authorization': `Bearer ${UPSTREAM_KEY}`,
        'User-Agent': USER_AGENT,
      },
    });
    if (!r.ok) {
      if (r.status === 404) return null;
      console.error(`[upstream-enrichment] ${ticker} ${r.status} ${await r.text().catch(() => '')}`);
      return null;
    }
    return await r.json() as UpstreamCoinResponse;
  } catch (err) {
    console.error(`[upstream-enrichment] ${ticker} fetch error:`, (err as Error).message);
    return null;
  }
}

export type UpstreamEnrichmentSummary = {
  scanned: number;
  fetched: number;
  enriched: number;
  notFound: number;
  errors: number;
  fieldsFilled: Record<string, number>;
  durationMs: number;
};

export async function runUpstreamEnrichment(): Promise<UpstreamEnrichmentSummary> {
  const startMs = Date.now();
  const summary: UpstreamEnrichmentSummary = {
    scanned: 0, fetched: 0, enriched: 0, notFound: 0, errors: 0,
    fieldsFilled: { pegCurrency: 0, backingType: 0, continent: 0, blockchains: 0, description: 0, contractAddresses: 0, image: 0, website: 0, twitterUrl: 0, telegramUrl: 0 },
    durationMs: 0,
  };
  const logPrefix = '[upstream-enrichment]';

  if (!UPSTREAM_KEY || !UPSTREAM_BASE) {
    console.warn(`${logPrefix} STABLECOIN_API_KEY or STABLECOIN_API_BASE_URL not set — skipping run`);
    summary.durationMs = Date.now() - startMs;
    return summary;
  }

  const db = await getDb();
  if (!db) {
    console.error(`${logPrefix} no db`);
    return summary;
  }

  // Only fetch rows that have AT LEAST ONE missing enrichable field.
  const candidates = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      pegCurrency: publicStablecoins.pegCurrency,
      backingType: publicStablecoins.backingType,
      continent: publicStablecoins.continent,
      blockchains: publicStablecoins.blockchains,
      description: publicStablecoins.description,
      contractAddresses: publicStablecoins.contractAddresses,
      image: publicStablecoins.image,
      website: publicStablecoins.website,
      twitterUrl: publicStablecoins.twitterUrl,
      telegramUrl: publicStablecoins.telegramUrl,
    })
    .from(publicStablecoins)
    .where(and(
      eq(publicStablecoins.live, 1),
      or(
        isNull(publicStablecoins.pegCurrency),
        isNull(publicStablecoins.backingType),
        isNull(publicStablecoins.continent),
        isNull(publicStablecoins.blockchains),
        isNull(publicStablecoins.description),
        isNull(publicStablecoins.contractAddresses),
        isNull(publicStablecoins.image),
        isNull(publicStablecoins.website),
        isNull(publicStablecoins.twitterUrl),
        isNull(publicStablecoins.telegramUrl),
      ),
    ));

  summary.scanned = candidates.length;
  console.log(`${logPrefix} scanning ${candidates.length} live=1 rows with at least one NULL enrichable field`);

  // Throttle: 1 request per ~500ms = 2/sec.
  for (const row of candidates) {
    const upstream = await fetchUpstreamCoin(row.ticker);
    if (upstream === null) {
      summary.notFound++;
      await new Promise(s => setTimeout(s, 500));
      continue;
    }
    summary.fetched++;

    // Build COALESCE-only patch — only set fields that are NULL on our side
    // AND populated on upstream's side. Never overwrite our existing data.
    const patch: Record<string, string> = {};
    if (!row.pegCurrency && upstream.peg_currency)        { patch.pegCurrency = upstream.peg_currency; summary.fieldsFilled.pegCurrency++; }
    if (!row.backingType && upstream.backing_type)        { patch.backingType = upstream.backing_type; summary.fieldsFilled.backingType++; }
    if (!row.continent && upstream.continent)             { patch.continent   = upstream.continent; summary.fieldsFilled.continent++; }
    if (!row.blockchains && upstream.blockchains && upstream.blockchains.length > 0) {
      patch.blockchains = JSON.stringify(upstream.blockchains);
      summary.fieldsFilled.blockchains++;
    }
    if (!row.description && upstream.description)         { patch.description = upstream.description; summary.fieldsFilled.description++; }
    if (!row.contractAddresses && upstream.platforms && Object.keys(upstream.platforms).length > 0) {
      patch.contractAddresses = JSON.stringify(upstream.platforms);
      summary.fieldsFilled.contractAddresses++;
    }
    if (!row.image && upstream.image)                     { patch.image       = upstream.image; summary.fieldsFilled.image++; }
    if (!row.website && upstream.links?.homepage)         { patch.website     = upstream.links.homepage; summary.fieldsFilled.website++; }
    if (!row.twitterUrl && upstream.links?.twitter)       { patch.twitterUrl  = upstream.links.twitter; summary.fieldsFilled.twitterUrl++; }
    if (!row.telegramUrl && upstream.links?.telegram)     { patch.telegramUrl = upstream.links.telegram; summary.fieldsFilled.telegramUrl++; }

    if (Object.keys(patch).length === 0) {
      await new Promise(s => setTimeout(s, 500));
      continue;
    }

    try {
      await db.update(publicStablecoins).set(patch).where(eq(publicStablecoins.id, row.id));
      summary.enriched++;
    } catch (err) {
      summary.errors++;
      console.error(`${logPrefix} ${row.ticker} update error:`, (err as Error).message);
    }

    await new Promise(s => setTimeout(s, 500));
  }

  summary.durationMs = Date.now() - startMs;
  const totalFills = Object.values(summary.fieldsFilled).reduce((s, n) => s + n, 0);
  console.log(`${logPrefix} done: ${summary.enriched}/${summary.scanned} rows enriched, ${totalFills} fields filled, ${summary.notFound} not-found, ${summary.errors} errors, ${(summary.durationMs / 1000).toFixed(1)}s`);
  console.log(`${logPrefix} fields:`, summary.fieldsFilled);
  return summary;
}

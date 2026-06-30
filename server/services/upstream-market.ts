/**
 * Upstream API — /market client.
 *
 * The catalogue + live market data source (one row per PROJECT, keyed by
 * coingecko_id). Read-only, server-to-server.
 * Pairs with the existing /coins enrichment in sync-stablecoins-from-upstream.ts.
 *
 * Auth: Bearer STABLECOIN_API_KEY (server-side env var only — never shipped to a
 * browser). Without a key, every fetch here no-ops to [] so the rest of the
 * pipeline (CoinGecko/DeFiLlama) keeps working.
 *
 * Configure STABLECOIN_API_BASE_URL to point at your upstream API endpoint.
 * Leave unset (or empty) to disable the upstream integration entirely — the
 * template ships with seed data and runs fine without it.
 */

const UPSTREAM_BASE = process.env.STABLECOIN_API_BASE_URL || '';
const UPSTREAM_KEY = process.env.STABLECOIN_API_KEY || '';
const USER_AGENT = 'stablecoinintel-upstream-market/1.0';

/** One coin as returned by the upstream GET /market. Numeric fields may be null. */
export interface UpstreamMarketCoin {
  ticker: string;
  name: string;
  image: string | null;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  price_change_24h: number | null;
  /** Percentage where 0.01 = 1% — NOT pre-multiplied by 100. */
  price_change_percentage_24h: number | null;
  slug: string | null;
  coingecko_id: string | null;
}

export function isUpstreamConfigured(): boolean {
  return !!UPSTREAM_KEY && !!UPSTREAM_BASE;
}

/** Fetch one page of the upstream catalogue. Returns [] on any failure or when unconfigured. */
export async function fetchUpstreamMarketPage(page: number, perPage = 500): Promise<UpstreamMarketCoin[]> {
  if (!UPSTREAM_KEY || !UPSTREAM_BASE) return [];
  const url = `${UPSTREAM_BASE}/market?vs_currency=usd&per_page=${Math.max(1, Math.min(500, perPage))}&page=${Math.max(1, page)}`;
  try {
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${UPSTREAM_KEY}`, 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      console.warn(`[upstream-market] page ${page} → ${r.status}`);
      return [];
    }
    // Guard against HTML fallback (wrong base URL) being parsed as data.
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      console.warn(`[upstream-market] page ${page} non-JSON content-type "${ct}" — check STABLECOIN_API_BASE_URL`);
      return [];
    }
    const body = await r.json().catch(() => null);
    return Array.isArray(body) ? (body as UpstreamMarketCoin[]) : [];
  } catch (err) {
    console.warn(`[upstream-market] page ${page} fetch error:`, (err as Error).message);
    return [];
  }
}

/**
 * Walk every page until an empty array (end-of-catalogue signal).
 * Hard-caps total pages so a misbehaving API can't loop forever.
 */
export async function fetchAllUpstreamMarket(perPage = 500, maxPages = 20): Promise<UpstreamMarketCoin[]> {
  if (!UPSTREAM_KEY || !UPSTREAM_BASE) return [];
  const all: UpstreamMarketCoin[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= maxPages; page++) {
    const rows = await fetchUpstreamMarketPage(page, perPage);
    if (rows.length === 0) break;
    for (const row of rows) {
      // One row per PROJECT, not per ticker: some tickers host multiple
      // distinct projects. Dedupe by the project identity
      // (coingecko_id → slug → ticker), NOT bare ticker.
      const key = (row.coingecko_id || row.slug || row.ticker || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push(row);
    }
    if (rows.length < perPage) break; // short page → last page
  }
  console.log(`[upstream-market] fetched ${all.length} coins from upstream /market`);
  return all;
}

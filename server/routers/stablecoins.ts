import { z } from 'zod';
import { eq, and, or, ilike, isNotNull, desc, asc, count, sql, sum } from 'drizzle-orm';
import { fetchCoinGeckoMarketData } from '../services/coingecko';
import { adminProcedure, publicProcedure, router } from '../_core/trpc';
import { getDb } from '../db';
import { cachedQuery } from '../cache';
import { snapshotQuery } from '../services/snapshots';
import { publicStablecoins, userWatchlists } from '../../drizzle/schema';
import { variantPenaltyBy, canonicalGroupId } from '../../shared/stablecoin-canonical';
import { resolveIssuer } from '../../shared/stablecoin-issuers';
import { isDormant } from '../../shared/stablecoin-dormancy';
import { deriveStatus, STATUS_SORT_RANK, type StablecoinStatus } from '../../shared/stablecoin-status';
import { normalizeChainName } from '../../shared/chain-normalize';
import { isNativeYieldBearing, classifyYield, type YieldTier, type YieldRisk } from '../../shared/yield-classify';
import { normalizeBacking, type BackingType } from '../../shared/backing-meta';
import { STABLECOIN_OVERRIDES } from '../../shared/stablecoin-overrides';

// Read-time enforcement of the override reject list. The catalogue-sync
// classifier rejects these at insert time, but rows added before an
// override was added still sit in the DB with live=1. Filtering here
// hides them immediately without needing a DB migration. Future sync
// runs will flip them to live=0; in the meantime they vanish from the
// directory.
const REJECTED_TICKERS: ReadonlySet<string> = new Set(
  Object.entries(STABLECOIN_OVERRIDES)
    .filter(([, v]) => v.accept === false)
    .map(([k]) => k.toUpperCase())
);

function isExcludedByOverride(ticker: string): boolean {
  return REJECTED_TICKERS.has((ticker || '').trim().toUpperCase());
}

// normalizeChainName now lives in shared/chain-normalize.ts (canonical alias map
// + junk filter + Title-Case fallback that collapses case-variant duplicates) and
// is imported above.

function parseBlockchainField(value: string | null | undefined): string[] {
  if (!value) return [];
  const raw = value.trim();
  if (!raw) return [];
  let parts: string[] = [];
  if (raw.startsWith('[') && raw.endsWith(']')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) parts = parsed.map((v: unknown) => String(v));
    } catch {}
  }
  if (parts.length === 0) parts = raw.split(/[,;|]/g);
  const blacklist = ['not specified', 'see coingecko', 'not captured', 'not disclosed', 'planned', 'off-chain', 'platform', 'multi-chain', 'compatible'];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const norm = normalizeChainName(p);
    if (!norm) continue;
    const l = norm.toLowerCase();
    if (blacklist.some((b) => l.includes(b))) continue;
    if (seen.has(l)) continue;
    seen.add(l);
    out.push(norm);
  }
  return out;
}

function extractSymbolFromLabel(label: string): string {
  const match = label.match(/\(([^)]+)\)$/);
  return match ? match[1] : label;
}

function getPegCurrency(ticker: string): string {
  const upper = ticker.toUpperCase();
  if (upper.includes('USD') || upper.includes('DAI') || upper === 'USDT' || upper === 'USDC') return 'USD';
  if (upper.includes('EUR')) return 'EUR';
  if (upper.includes('GBP') || upper.includes('POUND') || upper.includes('STERLING')) return 'GBP';
  if (upper.includes('JPY') || upper.includes('YEN')) return 'JPY';
  if (upper.includes('CNH') || upper.includes('CNY')) return 'CNH';
  if (upper.includes('AUD')) return 'AUD';
  if (upper.includes('NZD')) return 'NZD';
  if (upper.includes('SGD')) return 'SGD';
  if (upper.includes('KRW') || upper.includes('WON')) return 'KRW';
  if (upper.includes('BRL') || upper.includes('BRZ')) return 'BRL';
  if (upper.includes('MXN')) return 'MXN';
  if (upper.includes('ARS')) return 'ARS';
  if (upper.includes('COP')) return 'COP';
  if (upper.includes('TRY') || upper.includes('LIRA')) return 'TRY';
  if (upper.includes('RUB') || upper.includes('RUBLE')) return 'RUB';
  if (upper.includes('IDR') || upper.includes('RUPIAH')) return 'IDR';
  if (upper.includes('PHP')) return 'PHP';
  if (upper.includes('THB') || upper.includes('BAHT')) return 'THB';
  if (upper.includes('MYR') || upper.includes('RINGGIT')) return 'MYR';
  if (upper.includes('NGN') || upper.includes('NAIRA')) return 'NGN';
  if (upper.includes('KES') || upper.includes('SHILLING')) return 'KES';
  if (upper.includes('ZAR') || upper.includes('RAND')) return 'ZAR';
  if (upper.includes('CHF')) return 'CHF';
  if (upper.includes('PLN') || upper.includes('ZLOTY')) return 'PLN';
  if (upper.includes('SEK') || upper.includes('KRONA')) return 'SEK';
  if (upper.includes('CAD')) return 'CAD';
  if (upper.includes('HKD')) return 'HKD';
  if (upper.includes('TWD')) return 'TWD';
  if (upper.includes('UAH') || upper.includes('HRYVNIA')) return 'UAH';
  return 'USD';
}

function getContinentForCurrency(currency: string): string | null {
  const map: Record<string, string> = {
    USD: 'North America', EUR: 'Europe', GBP: 'Europe', JPY: 'Asia',
    CNY: 'Asia', CNH: 'Asia', AUD: 'Oceania', SGD: 'Asia', KRW: 'Asia',
    BRL: 'South America', MXN: 'South America', ARS: 'South America',
    ZAR: 'Africa',
  };
  return map[currency] || null;
}

function getAllContinents(): string[] {
  return ['Global', 'North America', 'Europe', 'Asia', 'LatAM', 'Africa', 'Oceania'];
}

function formatLarge(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0.00';
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

export interface StablecoinLiveData {
  id: string; slug: string; coinGeckoId: string; defiLlamaId?: string;
  ticker: string; name: string; regulatoryStatus?: string | null;
  price: number; marketCap: number; volume24h: number; circulatingSupply: number;
  totalSupply: number | null; priceChange24h: number; priceChangePercentage24h: number;
  imageUrl: string; backingType: string; blockchain: string[]; targetCurrency: string;
  pegDeviation: number; pegStabilityScore: number; continent: string; lastUpdated: string | null;
  issuer?: string | null;
  country?: string | null;
  // ISO first-seen date — feeds the Safety Score maturity pillar.
  createdAt?: string | null;
  // Has market cap but no real volume for 30+ days. Kept for back-compat
  // (some downstream callers still read it); status is the canonical
  // field — `dormant === (status === 'dormant')`.
  dormant: boolean;
  // Coarse-grained label used for badges, filter chips, and default sort.
  // See shared/stablecoin-status.ts for the taxonomy + precedence rules.
  status: StablecoinStatus;
}

export interface StablecoinStats {
  totalStablecoins: number; totalMarketCap: number; totalVolume24h: number; avgPegDeviation: number;
}

export interface StablecoinListResponse {
  stablecoins: StablecoinLiveData[]; stats: StablecoinStats; continents: string[]; lastUpdated: string;
}

type CoinRow = typeof publicStablecoins.$inferSelect;

function mapCoinToLiveData(coin: CoinRow): StablecoinLiveData {
  const CONTINENT_DISPLAY: Record<string, string> = { 'South America': 'LatAM' };
  // Normalize backingType — DB now stores 'Fiat', 'Crypto', 'Commodity', 'Algorithmic', 'Hybrid'
  // Also handle legacy values (FIAT_BACKED etc.) for safety
  let backingTypeString = 'unknown';
  const bt = (coin.backingType || '').toLowerCase().trim();
  if (bt === 'fiat' || bt === 'fiat_backed' || bt === 'fiat-backed') backingTypeString = 'Fiat';
  else if (bt === 'crypto' || bt === 'crypto_backed' || bt === 'crypto-backed') backingTypeString = 'Crypto';
  else if (bt === 'commodity' || bt === 'commodity_backed') backingTypeString = 'Commodity';
  else if (bt === 'algorithmic' || bt === 'algo') backingTypeString = 'Algorithmic';
  else if (bt === 'hybrid') backingTypeString = 'Hybrid';
  else if (bt === 'bonds_backed' || bt === 'bonds') backingTypeString = 'Bonds';

  const tickerSymbol = extractSymbolFromLabel(coin.ticker) || coin.ticker;
  const targetCurrency = coin.pegCurrency || getPegCurrency(tickerSymbol);
  const rawContinent = (coin.continent || '').trim() || getContinentForCurrency(targetCurrency) || 'Global';
  const continentValue = CONTINENT_DISPLAY[rawContinent] || rawContinent;

  return {
    id: String(coin.id),
    slug: coin.ticker.toLowerCase(),
    coinGeckoId: coin.coingeckoId || '',
    defiLlamaId: coin.defillamaId || undefined,
    ticker: coin.ticker,
    name: coin.name || coin.ticker,
    regulatoryStatus: coin.regulatoryStatus || null,
    price: coin.price ? parseFloat(coin.price.toString()) : 0,
    marketCap: coin.marketCap ? parseFloat(coin.marketCap.toString()) : 0,
    volume24h: coin.volume24h ? parseFloat(coin.volume24h.toString()) : 0,
    circulatingSupply: coin.circulatingSupply ? parseFloat(coin.circulatingSupply.toString()) : 0,
    totalSupply: coin.totalSupply ? parseFloat(coin.totalSupply.toString()) : null,
    priceChange24h: coin.priceChange24h ? parseFloat(coin.priceChange24h.toString()) : 0,
    priceChangePercentage24h: coin.change24h ? parseFloat(coin.change24h.toString()) : 0,
    imageUrl: coin.image || '',
    backingType: backingTypeString,
    blockchain: parseBlockchainField(coin.blockchains),
    targetCurrency,
    pegDeviation: 0,
    pegStabilityScore: 0,
    continent: continentValue,
    country: (coin as any).country || null,
    lastUpdated: coin.updatedAt ? coin.updatedAt.toISOString() : null,
    createdAt: coin.createdAt ? coin.createdAt.toISOString() : null,
    issuer: (coin as any).issuer || (coin as any).entityType || null,
    dormant: false, // set in getMergedCatalogue from raw activity columns
    status: 'active', // set in getMergedCatalogue from raw activity columns
  };
}

// ───────────────────────────────────────────────────────────────────────────
// CANONICAL MERGE — READ THIS BEFORE TOUCHING THE STABLECOIN DIRECTORY/DETAIL
//
// CoinGecko & DeFiLlama list every chain + bridge deployment of a coin as its
// OWN entry: "Tether", "Osmosis allUSDT", "Map Bridged USDT (Map)", "DAI on
// PulseChain", "USD1 [Old]", etc. They all inherit the PARENT's market cap, so
// rendered raw the directory shows the same asset 3–4× with identical numbers.
//
// PRODUCT RULE (do not regress — this has broken repeatedly):
//   * The directory shows ONE row per asset, keyed by ticker symbol.
//   * That row's chain list is the UNION of every deployment's chains.
//   * The detail page aggregates chains/contracts across all deployments too.
//
// ANY new query that reads `publicStablecoins` for a user-facing list or detail
// view MUST pass results through collapseToCanonical() (lists) or apply the
// same symbol-group merge (detail). Do NOT "optimise" this away or add a new
// endpoint that returns raw rows. If two genuinely-different projects ever
// share a ticker, special-case them here — never by removing the merge.
// ───────────────────────────────────────────────────────────────────────────

// Grouping key + variant ranking now live in shared/stablecoin-canonical.ts
// so the read merge, the dedupe sweep and catalogue-sync can never disagree.
// `canonicalKey` strips a trailing "(SYMBOL)" label before delegating, then
// applies any registered TICKER_COLLISION_SPLITS via canonicalGroupId. If two
// genuinely different projects share a ticker, register the split THERE —
// never weaken this. (CLAUDE.md "Stablecoin canonical merge".)
export function canonicalKey(ticker: string, coingeckoId?: string | null): string {
  return canonicalGroupId(extractSymbolFromLabel((ticker || '').trim()), coingeckoId);
}

export function variantPenalty(c: StablecoinLiveData): number {
  return variantPenaltyBy(c.name || '', c.coinGeckoId || '', c.ticker || '');
}

// Issuer for a canonical asset on the detail endpoints: first non-null across
// the deployment group, then the curated fallback (so Tether et al. never
// show "—"). Mirrors the list-side coalesce in collapseToCanonical.
export function coalesceIssuer(rows: any[], ticker: string): string | null {
  const upstream =
    rows
      .map((r) => r?.issuer || r?.entityType)
      .find((v) => v && String(v).trim()) ?? null;
  return resolveIssuer(ticker, upstream);
}

// Detail-side counterpart of collapseToCanonical: given every raw DB row that
// shares a ticker symbol, pick the canonical primary row and aggregate the
// chain + contract footprint across ALL deployments. Used by every coin-detail
// endpoint so the page shows one merged asset regardless of entry point.
export function mergeAssetRows(
  rows: any[],
): { primary: any; chains: string[]; contracts: any[] } | null {
  if (!rows.length) return null;
  const primary = [...rows].sort((a, b) => {
    const liveDelta = (b.live ?? 0) - (a.live ?? 0);
    if (liveDelta !== 0) return liveDelta;
    const pd =
      variantPenaltyBy(a.name || '', a.coingeckoId || '', a.ticker || '') -
      variantPenaltyBy(b.name || '', b.coingeckoId || '', b.ticker || '');
    if (pd !== 0) return pd;
    return (Number(b.marketCap) || 0) - (Number(a.marketCap) || 0);
  })[0];

  const chains: string[] = [];
  const chainSeen = new Set<string>();
  for (const r of rows) {
    for (const ch of parseBlockchainField(r.blockchains)) {
      const k = ch.toLowerCase();
      if (chainSeen.has(k)) continue;
      chainSeen.add(k);
      chains.push(ch);
    }
  }

  const contracts: any[] = [];
  const contractSeen = new Set<string>();
  for (const r of rows) {
    let parsed: any = [];
    try {
      parsed = r.contractAddresses ? JSON.parse(r.contractAddresses) : [];
    } catch {
      parsed = [];
    }
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? Object.entries(parsed).map(([chain, address]) => ({ chain, address }))
        : [];
    for (const entry of list) {
      const k = JSON.stringify(entry).toLowerCase();
      if (contractSeen.has(k)) continue;
      contractSeen.add(k);
      contracts.push(entry);
    }
  }

  return { primary, chains, contracts };
}

export function unionChains(groups: StablecoinLiveData[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of groups) {
    for (const ch of v.blockchain || []) {
      const k = ch.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(ch);
    }
  }
  return out;
}

// Collapse every chain/bridge deployment into one canonical row per ticker.
// Headline numbers come from the primary (parent) row — we do NOT sum market
// cap, because the variants all report the SAME parent aggregate and summing
// would multiply it. The chain list is unioned so nothing is lost.
export function collapseToCanonical(coins: StablecoinLiveData[]): StablecoinLiveData[] {
  const groups = new Map<string, StablecoinLiveData[]>();
  for (const c of coins) {
    const k = canonicalKey(c.ticker, c.coinGeckoId);
    let arr = groups.get(k);
    if (!arr) {
      arr = [];
      groups.set(k, arr);
    }
    arr.push(c);
  }
  const out: StablecoinLiveData[] = [];
  for (const group of groups.values()) {
    const primary = [...group].sort((a, b) => {
      const pd = variantPenalty(a) - variantPenalty(b);
      if (pd !== 0) return pd;
      return (b.marketCap || 0) - (a.marketCap || 0);
    })[0];
    // Issuer: take the first non-null across the deployment group (a sibling
    // chain row often has it when the primary doesn't), then fall back to the
    // curated map so well-known issuers never render as "—".
    const coalescedIssuer =
      group.map((g) => g.issuer).find((v) => v && String(v).trim()) ?? null;
    out.push({
      ...primary,
      blockchain: unionChains(group),
      issuer: resolveIssuer(primary.ticker, coalescedIssuer),
    });
  }
  return out;
}

// SINGLE SOURCE OF TRUTH for the user-facing catalogue. Every list, count and
// total-market-cap surface MUST read from here so the directory and the
// headline numbers can never disagree. Returns ONE canonical row per asset
// (chain/bridge deployments collapsed — see the CANONICAL MERGE note above).
// Snapshot-cached so the merge runs at most once per 5 min across all callers.
export async function getMergedCatalogue(): Promise<StablecoinLiveData[]> {
  return snapshotQuery('stablecoins:marketData:full', 5 * 60 * 1000, async () => {
    const db = await getDb();
    if (!db) throw new Error('Database not available');
    const dbStablecoins = await db.select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      image: publicStablecoins.image,
      coingeckoId: publicStablecoins.coingeckoId,
      price: publicStablecoins.price,
      marketCap: publicStablecoins.marketCap,
      volume24h: publicStablecoins.volume24h,
      change24h: publicStablecoins.change24h,
      circulatingSupply: publicStablecoins.circulatingSupply,
      totalSupply: publicStablecoins.totalSupply,
      pegCurrency: publicStablecoins.pegCurrency,
      continent: publicStablecoins.continent,
      blockchains: publicStablecoins.blockchains,
      backingType: publicStablecoins.backingType,
      regulatoryStatus: publicStablecoins.regulatoryStatus,
      issuer: publicStablecoins.issuer,
      entityType: publicStablecoins.entityType,
      country: publicStablecoins.country,
      live: publicStablecoins.live,
      updatedAt: publicStablecoins.updatedAt,
      defillamaId: publicStablecoins.defillamaId,
      priceChange24h: publicStablecoins.priceChange24h,
      lastVolumeAt: publicStablecoins.lastVolumeAt,
      createdAt: publicStablecoins.createdAt,
    }).from(publicStablecoins).where(
      and(
        eq(publicStablecoins.live, 1),
        // Defence-in-depth: never surface commodity-backed rows in the
        // directory. Policy: USD/fiat-pegged stablecoins are in — fiat,
        // T-bill, crypto-collateralised (DAI/FRAX/LUSD/GHO), algorithmic
        // (USDD) and delta-neutral synthetic (USDe) all count. ONLY
        // commodity-backed (gold/silver — PAXG/XAUT) stays out: it swings
        // tens of percent in USD terms, so it isn't a stablecoin.
        sql`(
          "backingType" IS NULL OR (
            LOWER("backingType") NOT LIKE '%commodity%'
            AND LOWER("backingType") NOT LIKE '%gold%'
            AND LOWER("backingType") NOT LIKE '%silver%'
          )
        )`,
      ),
    );
    if (dbStablecoins.length === 0) {
      console.log('[PublicStablecoinsAPI] DB empty — ensure seed + cron is running.');
    }
    // Read-time override enforcement — drop any row whose ticker is in
    // the explicit reject list. Catches stale rows that pre-date a recent
    // override addition (catalogue-sync will eventually flip live=0, but
    // we don't want to wait a sync cycle for the directory to look right).
    const beforeOverride = dbStablecoins.length;
    const filteredByOverride = (dbStablecoins as any[]).filter(
      (r) => !isExcludedByOverride(r.ticker)
    );
    const dropped = beforeOverride - filteredByOverride.length;
    if (dropped > 0) {
      console.log(`[PublicStablecoinsAPI] read-time override filter dropped ${dropped} rows`);
    }
    // Derive dormancy + status from raw activity columns (mcap + volume +
    // last qualifying-volume timestamp + ticker). Computed per row from the
    // raw DB record (before canonical merge) so we use the primary row's
    // own clock, then carried onto the canonical primary by id. See
    // shared/stablecoin-dormancy.ts + shared/stablecoin-status.ts.
    const dormantById = new Map<string, boolean>();
    const statusById = new Map<string, StablecoinStatus>();
    for (const r of filteredByOverride) {
      const dInput = {
        marketCap: Number(r.marketCap),
        volume24h: Number(r.volume24h),
        lastVolumeAt: r.lastVolumeAt,
        createdAt: r.createdAt,
      };
      dormantById.set(String(r.id), isDormant(dInput));
      statusById.set(String(r.id), deriveStatus({ ticker: r.ticker, ...dInput }));
    }
    const mapped = filteredByOverride.map(mapCoinToLiveData as any) as StablecoinLiveData[];
    return collapseToCanonical(mapped).map((c) => ({
      ...c,
      dormant: dormantById.get(String(c.id)) ?? false,
      status: statusById.get(String(c.id)) ?? 'active',
    }));
  });
}

export const stablecoinsRouter = router({
  // Get all stablecoins (alias for marketData with no filters)
  //
  // Default behaviour (changed 2026-05-22): returns EVERY canonical coin,
  // including dormant / low-cap / RWA-OTC / deprecated, each with a
  // `status` label so the client can render badges and let the user filter.
  // The legacy `includeDormant` flag is now a no-op kept for back-compat —
  // dormant coins are always returned (clients filter via `status` instead).
  // To restrict the response to a subset of statuses, pass `statuses=[...]`.
  getAll: publicProcedure
    .input(z.object({
      continent: z.string().optional(),
      blockchain: z.string().optional(),
      search: z.string().optional(),
      includeDormant: z.boolean().optional(), // deprecated — dormant always included
      statuses: z.array(z.enum([
        'active', 'low-volume', 'dormant', 'low-cap', 'new-launch', 'rwa-otc', 'institutional', 'deprecated',
      ])).optional(),
    }).optional().default({}))
    .query(async ({ input }) => {
      // Cache key keyed only on filters that change the payload. `statuses`
      // is sorted+joined so [a,b] and [b,a] hit the same cache entry.
      const statusKey = (input.statuses ?? []).slice().sort().join(',');
      const cacheKey = `stablecoins:getAll:${input.continent || ''}:${input.blockchain || ''}:${statusKey}`;
      const hasSearch = Boolean(input.search);

      const fetchFn = async (): Promise<StablecoinListResponse> => {
        // Canonical, deduped (see getMergedCatalogue / the CANONICAL MERGE
        // note). Do NOT go back to a raw db.select().from(publicStablecoins)
        // here — that re-introduces every chain/bridge duplicate and inflates
        // the count. Search/continent/blockchain are filtered in-memory below.
        let stablecoins: StablecoinLiveData[] = await getMergedCatalogue();

        // Status filter — only restrict when the caller asked. Default is
        // "give me everything" so the client can render every coin with a
        // badge and let the user decide what to hide.
        if (input.statuses && input.statuses.length > 0) {
          const allowed = new Set(input.statuses);
          stablecoins = stablecoins.filter((s) => allowed.has(s.status));
        }

        if (input.search) {
          const q = input.search.toLowerCase();
          stablecoins = stablecoins.filter(
            (s) =>
              (s.name || '').toLowerCase().includes(q) ||
              s.ticker.toLowerCase().includes(q),
          );
        }

        // Continent filter
        if (input.continent && input.continent !== 'Global') {
          const filterValue = input.continent === 'LatAM' ? ['LatAM', 'South America'] : [input.continent];
          stablecoins = stablecoins.filter((s) => filterValue.includes(s.continent));
        }

        // Blockchain filter
        if (input.blockchain) {
          stablecoins = stablecoins.filter((s) =>
            s.blockchain.some((b) => b.toLowerCase().includes(input.blockchain!.toLowerCase()))
          );
        }

        // Default sort: status priority (active first, deprecated last) →
        // then market cap desc within each status bucket. Clients that want
        // pure mcap-desc can re-sort on the client; the API gives a sane
        // default so the table is readable without any UI work.
        stablecoins.sort((a, b) => {
          const sd = STATUS_SORT_RANK[a.status] - STATUS_SORT_RANK[b.status];
          if (sd !== 0) return sd;
          return b.marketCap - a.marketCap;
        });

        const stats: StablecoinStats = {
          totalStablecoins: stablecoins.length,
          totalMarketCap: stablecoins.reduce((sum, s) => sum + (s.marketCap || 0), 0),
          totalVolume24h: stablecoins.reduce((sum, s) => sum + (s.volume24h || 0), 0),
          avgPegDeviation: stablecoins.length > 0
            ? stablecoins.reduce((sum, s) => sum + Math.abs(s.pegDeviation), 0) / stablecoins.length
            : 0,
        };

        return {
          stablecoins,
          stats,
          continents: getAllContinents(),
          lastUpdated: new Date().toISOString(),
        } as StablecoinListResponse;
      };

      // Skip cache for search queries (need fresh results)
      if (hasSearch) return fetchFn();

      // Cache unfiltered/filtered results for 5 minutes
      return cachedQuery(cacheKey, fetchFn, { ttl: 300000 });
    }),

  // Get coin images from CoinGecko by IDs
  getCoinImages: publicProcedure
    .input(z.object({ coinIds: z.array(z.string()) }))
    .query(async ({ input }) => {
      try {
        const cgData = await fetchCoinGeckoMarketData(input.coinIds);
        const imageMap: Record<string, string> = {};
        cgData.forEach(coin => {
          if (coin.image) imageMap[coin.id] = coin.image;
        });
        return imageMap;
      } catch (error) {
        console.error('Failed to fetch CoinGecko images:', error);
        return {};
      }
    }),
  
  // Admin: Update all stablecoin images from CoinGecko
  updateAllImages: adminProcedure.mutation(async () => {
    const db = await getDb();
    if (!db) throw new Error('Database not available');

    const stablecoinsWithCg = await db
      .select({ id: publicStablecoins.id, ticker: publicStablecoins.ticker, coingeckoId: publicStablecoins.coingeckoId })
      .from(publicStablecoins)
      .where(and(eq(publicStablecoins.live, 1), isNotNull(publicStablecoins.coingeckoId)));

    const coinIds = [...new Set(stablecoinsWithCg.map(s => s.coingeckoId).filter((v): v is string => Boolean(v)))];
    const cgData = await fetchCoinGeckoMarketData(coinIds);
    
    const imageMap = new Map<string, string>();
    cgData.forEach(coin => { if (coin.image) imageMap.set(coin.id, coin.image); });

    let updated = 0;
    for (const coin of stablecoinsWithCg) {
      if (coin.coingeckoId && imageMap.has(coin.coingeckoId)) {
        await db.update(publicStablecoins)
          .set({ image: imageMap.get(coin.coingeckoId)! })
          .where(eq(publicStablecoins.id, coin.id));
        updated++;
      }
    }

    return { success: true, updated, total: stablecoinsWithCg.length };
  }),

    marketData: publicProcedure
    .input(z.object({
      continent: z.string().optional(),
      blockchain: z.string().optional(),
      search: z.string().optional(),
      sortBy: z.string().optional().default('marketCap'),
      sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
      // Bounded so bad inputs can't produce wrong slices or bloat the payload.
      // Before: page=0 → slice(-50,0) returned []; page=-1 sliced from the TAIL
      // under a bogus page number; fractional/NaN/Infinity slipped through. The
      // ceiling on `limit` stays well above the directory's real limit:1000
      // (it fetches the whole ~450-row catalogue and paginates client-side).
      page: z.number().int().min(1).max(100_000).optional().default(1),
      limit: z.number().int().min(1).max(5000).optional().default(50),
      includeExternal: z.boolean().optional().default(false),
      includeDormant: z.boolean().optional().default(false), // deprecated — see getAll
      statuses: z.array(z.enum([
        'active', 'low-volume', 'dormant', 'low-cap', 'new-launch', 'rwa-otc', 'institutional', 'deprecated',
      ])).optional(),
    }))
    .query(async ({ input }) => {
      // Snapshot caches the FULL mapped catalogue. Every per-request transform
      // (search/continent/blockchain filter, sort, pagination) happens after
      // the cache read so the cached payload is input-independent. Previous
      // versions of this procedure cached the already-sliced response under a
      // single key — which meant whichever caller hit first locked in their
      // limit + sort for everyone else.

      // Canonical, deduped, snapshot-cached. One row per asset — every chain
      // variant ("Osmosis allUSDT", "Map Bridged USDT", "DAI on PulseChain",
      // "USD1 [Old]"...) is already collapsed. Filtering, sorting, pagination
      // AND the stats below all run on this merged set, so the directory and
      // the headline count can never disagree.
      const allCoins = await getMergedCatalogue();

      // ── Per-request filtering + sorting + pagination ─────────────────────
      let stablecoins: StablecoinLiveData[] = allCoins;

      // Default: show every coin so the client can render badges + filter.
      // Pass `statuses` to restrict. Legacy `includeDormant=false` is
      // honoured for back-compat (drops only dormant rows); new callers
      // should use `statuses` instead.
      if (input.statuses && input.statuses.length > 0) {
        const allowed = new Set(input.statuses);
        stablecoins = stablecoins.filter((s) => allowed.has(s.status));
      } else if (!input.includeDormant) {
        stablecoins = stablecoins.filter((s) => !s.dormant);
      }

      if (input.search) {
        const q = input.search.toLowerCase();
        stablecoins = stablecoins.filter(
          (s) =>
            (s.name || '').toLowerCase().includes(q) ||
            s.ticker.toLowerCase().includes(q),
        );
      }

      if (input.continent && input.continent !== 'Global') {
        const filterValue =
          input.continent === 'LatAM' ? ['LatAM', 'South America'] : [input.continent];
        stablecoins = stablecoins.filter((s) => filterValue.includes(s.continent));
      }

      if (input.blockchain) {
        const needle = input.blockchain.toLowerCase();
        stablecoins = stablecoins.filter((s) =>
          s.blockchain.some((b) => b.toLowerCase().includes(needle)),
        );
      }

      const stats: StablecoinStats = {
        totalStablecoins: stablecoins.length,
        totalMarketCap: stablecoins.reduce((sum, s) => sum + (s.marketCap || 0), 0),
        totalVolume24h: stablecoins.reduce((sum, s) => sum + (s.volume24h || 0), 0),
        avgPegDeviation:
          stablecoins.length > 0
            ? stablecoins.reduce((sum, s) => sum + Math.abs(s.pegDeviation), 0) /
              stablecoins.length
            : 0,
      };

      const sorted = [...stablecoins].sort((a, b) => {
        let aVal: number | string = 0;
        let bVal: number | string = 0;
        switch (input.sortBy) {
          case 'price': aVal = a.price; bVal = b.price; break;
          case 'marketCap': aVal = a.marketCap; bVal = b.marketCap; break;
          case 'volume24h': aVal = a.volume24h; bVal = b.volume24h; break;
          case 'priceChange24h': aVal = a.priceChangePercentage24h; bVal = b.priceChangePercentage24h; break;
          case 'name': aVal = a.name.toLowerCase(); bVal = b.name.toLowerCase(); break;
          case 'ticker': aVal = a.ticker.toLowerCase(); bVal = b.ticker.toLowerCase(); break;
          case 'pegDeviation': aVal = Math.abs(a.pegDeviation); bVal = Math.abs(b.pegDeviation); break;
          default: aVal = a.marketCap; bVal = b.marketCap;
        }
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return input.sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return input.sortOrder === 'asc'
          ? (aVal as number) - (bVal as number)
          : (bVal as number) - (aVal as number);
      });

      const startIndex = (input.page - 1) * input.limit;
      return {
        stablecoins: sorted.slice(startIndex, startIndex + input.limit),
        stats,
        continents: getAllContinents(),
        lastUpdated: new Date().toISOString(),
      } as StablecoinListResponse;
    }),

  // Reserves leaderboard — ranks every coin that has a reserve snapshot by
  // transparency tier (on_chain > big4_monthly > big4_quarterly > attested_*
  // > self_reported), tiebreaking on market cap. Used by the homepage
  // ReservesLeaderboard tile. Returns up to `limit` rows.
  reservesLeaderboard: publicProcedure
    .input(z.object({ limit: z.number().int().min(1).max(50).optional() }).optional())
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
      const limit = input?.limit ?? 8;
      // Pull every live row with a non-null reserves blob. Parsing in JS so
      // we can rank by confidence tier — PG can't do that cleanly without
      // either a JSONB cast or a CASE ladder.
      const rows = await db
        .select({
          ticker: publicStablecoins.ticker,
          name: publicStablecoins.name,
          image: publicStablecoins.image,
          marketCap: publicStablecoins.marketCap,
          reserves: publicStablecoins.reserves,
          reservesSyncedAt: publicStablecoins.reservesSyncedAt,
        })
        .from(publicStablecoins)
        .where(and(eq(publicStablecoins.live, 1), isNotNull(publicStablecoins.reserves)));

      const tierRank: Record<string, number> = {
        on_chain: 100,
        big4_monthly: 90,
        big4_quarterly: 80,
        attested_monthly: 70,
        attested_quarterly: 60,
        self_reported: 40,
        unknown: 0,
      };

      const enriched = rows
        .map(r => {
          try {
            const snap = JSON.parse(r.reserves as string) as { confidence?: string; attestor?: string | null };
            return {
              ticker: r.ticker,
              name: r.name,
              image: r.image,
              marketCap: r.marketCap ? Number(r.marketCap) : null,
              confidence: snap.confidence ?? 'unknown',
              attestor: snap.attestor ?? null,
              tier: tierRank[snap.confidence ?? 'unknown'] ?? 0,
              reservesSyncedAt: r.reservesSyncedAt?.toISOString() ?? null,
            };
          } catch {
            return null;
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => {
          if (b.tier !== a.tier) return b.tier - a.tier;
          return (b.marketCap ?? 0) - (a.marketCap ?? 0);
        })
        .slice(0, limit);

      return enriched;
    }),

  // Safety Scores for the homepage: the strongest-rated coins + a "watch" list
  // of notable (>$50M) coins scoring poorly, plus the grade distribution. Hourly
  // snapshot — scores move slowly and this walks the whole catalogue. See
  // shared/safety-score.ts for the methodology.
  safetyLeaderboard: publicProcedure.query(async () => {
    return snapshotQuery('safety:leaderboard', 60 * 60 * 1000, async () => {
      const { buildSafetyLeaderboard } = await import('../services/safety');
      const catalogue = await getMergedCatalogue();
      return buildSafetyLeaderboard(catalogue);
    });
  }),

  // Full safety ranking — every rated coin, strongest-first. Powers the /safety
  // leaderboard page. Hourly snapshot (walks + scores the whole catalogue).
  safetyRanked: publicProcedure.query(async () => {
    return snapshotQuery('safety:ranked', 60 * 60 * 1000, async () => {
      const { buildSafetyRanked } = await import('../services/safety');
      const catalogue = await getMergedCatalogue();
      return buildSafetyRanked(catalogue);
    });
  }),

  // The stablecoin landscape per chain — powers the /chains ecosystem view.
  // `count` is exact (a coin is on a chain or it isn't). `mcapAccessible` sums the
  // full asset market cap of every stablecoin deployed on the chain — a multi-chain
  // asset counts on each chain it lives on, i.e. value REACHABLE from that chain,
  // not chain-exclusive TVL (we don't have reliable per-chain supply splits). Chains
  // are canonical (see shared/chain-normalize.ts).
  byChain: publicProcedure.query(async () => {
    return snapshotQuery('stablecoins:byChain', 5 * 60 * 1000, async () => {
      const cat = await getMergedCatalogue();
      const map = new Map<string, { chain: string; count: number; mcap: number; coins: { ticker: string; imageUrl: string; marketCap: number }[] }>();
      for (const c of cat) {
        for (const ch of c.blockchain || []) {
          let e = map.get(ch);
          if (!e) { e = { chain: ch, count: 0, mcap: 0, coins: [] }; map.set(ch, e); }
          e.count++;
          e.mcap += c.marketCap || 0;
          e.coins.push({ ticker: c.ticker, imageUrl: c.imageUrl, marketCap: c.marketCap || 0 });
        }
      }
      const chains = [...map.values()]
        .map((e) => ({
          chain: e.chain,
          count: e.count,
          mcapAccessible: Math.round(e.mcap),
          topCoins: e.coins.sort((a, b) => b.marketCap - a.marketCap).slice(0, 6).map((c) => ({ ticker: c.ticker, imageUrl: c.imageUrl })),
        }))
        .sort((a, b) => b.count - a.count);
      return { chains, totalChains: chains.length, updatedAt: new Date().toISOString() };
    });
  }),

  // One chain's full stablecoin landscape — powers /chains/:chain. Reuses the
  // cached safety ranking + merged catalogue, so it's a couple of cache hits.
  // Returns null for a chain with no stablecoins.
  chainDetail: publicProcedure
    .input(z.object({ chain: z.string().min(1).max(60) }))
    .query(async ({ input }) => {
      const target = normalizeChainName(input.chain);
      if (!target) return null;
      return snapshotQuery(`stablecoins:chainDetail:${target.toLowerCase()}`, 10 * 60 * 1000, async () => {
        const cat = await getMergedCatalogue();
        const ranked = await snapshotQuery('safety:ranked', 60 * 60 * 1000, async () => {
          const { buildSafetyRanked } = await import('../services/safety');
          return buildSafetyRanked(await getMergedCatalogue());
        });
        const gradeByTicker = new Map(ranked.coins.map((c) => [c.ticker.toUpperCase(), { grade: c.grade, overall: c.overall }]));
        const tl = target.toLowerCase();
        const onChain = cat.filter((c) => (c.blockchain || []).some((ch) => ch.toLowerCase() === tl));
        if (onChain.length === 0) return null;
        const coins = onChain
          .map((c) => {
            const g = gradeByTicker.get(c.ticker.toUpperCase());
            return {
              ticker: c.ticker, name: c.name, imageUrl: c.imageUrl,
              marketCap: c.marketCap || 0, price: c.price ?? null,
              grade: g?.grade ?? 'UNRATED', overall: g?.overall ?? null,
              chainCount: (c.blockchain || []).length,
            };
          })
          .sort((a, b) => b.marketCap - a.marketCap);
        const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, UNRATED: 0 };
        for (const c of coins) distribution[c.grade] = (distribution[c.grade] || 0) + 1;
        const mcapAccessible = Math.round(coins.reduce((s, c) => s + c.marketCap, 0));
        return { chain: target, count: coins.length, mcapAccessible, distribution, coins: coins.slice(0, 150), updatedAt: new Date().toISOString() };
      });
    }),

  // The stablecoin landscape by peg currency — powers /currencies. Each coin has
  // exactly ONE peg currency, so both counts AND totals are exact (no over-count).
  byCurrency: publicProcedure.query(async () => {
    return snapshotQuery('stablecoins:byCurrency', 5 * 60 * 1000, async () => {
      const cat = await getMergedCatalogue();
      const map = new Map<string, { currency: string; count: number; mcap: number; coins: { ticker: string; imageUrl: string; marketCap: number }[] }>();
      for (const c of cat) {
        const cur = (c.targetCurrency || 'USD').toUpperCase();
        let e = map.get(cur);
        if (!e) { e = { currency: cur, count: 0, mcap: 0, coins: [] }; map.set(cur, e); }
        e.count++;
        e.mcap += c.marketCap || 0;
        e.coins.push({ ticker: c.ticker, imageUrl: c.imageUrl, marketCap: c.marketCap || 0 });
      }
      const currencies = [...map.values()]
        .map((e) => ({
          currency: e.currency,
          count: e.count,
          totalMarketCap: Math.round(e.mcap),
          topCoins: e.coins.sort((a, b) => b.marketCap - a.marketCap).slice(0, 6).map((c) => ({ ticker: c.ticker, imageUrl: c.imageUrl })),
        }))
        .sort((a, b) => b.count - a.count);
      return { currencies, totalCurrencies: currencies.length, updatedAt: new Date().toISOString() };
    });
  }),

  // One currency's stablecoins — powers /currencies/:currency.
  currencyDetail: publicProcedure
    .input(z.object({ currency: z.string().min(1).max(10) }))
    .query(async ({ input }) => {
      const cur = input.currency.toUpperCase();
      return snapshotQuery(`stablecoins:currencyDetail:${cur}`, 10 * 60 * 1000, async () => {
        const cat = await getMergedCatalogue();
        const ranked = await snapshotQuery('safety:ranked', 60 * 60 * 1000, async () => {
          const { buildSafetyRanked } = await import('../services/safety');
          return buildSafetyRanked(await getMergedCatalogue());
        });
        const gradeByTicker = new Map(ranked.coins.map((c) => [c.ticker.toUpperCase(), { grade: c.grade, overall: c.overall }]));
        const onCur = cat.filter((c) => (c.targetCurrency || 'USD').toUpperCase() === cur);
        if (onCur.length === 0) return null;
        const coins = onCur
          .map((c) => {
            const g = gradeByTicker.get(c.ticker.toUpperCase());
            return { ticker: c.ticker, name: c.name, imageUrl: c.imageUrl, marketCap: c.marketCap || 0, price: c.price ?? null, grade: g?.grade ?? 'UNRATED', overall: g?.overall ?? null };
          })
          .sort((a, b) => b.marketCap - a.marketCap);
        const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, UNRATED: 0 };
        for (const c of coins) distribution[c.grade] = (distribution[c.grade] || 0) + 1;
        const totalMarketCap = Math.round(coins.reduce((s, c) => s + c.marketCap, 0));
        return { currency: cur, count: coins.length, totalMarketCap, distribution, coins: coins.slice(0, 150), updatedAt: new Date().toISOString() };
      });
    }),

  // Stablecoin yield landscape — powers /yield. Splits hold-to-earn (native
  // T-bill accrual) from deposit-to-earn (DeFi pools), and tiers each by how
  // durable / risky the yield is (shared/yield-classify.ts). NOT sorted to
  // flatter high APYs — the tier tells the truth the number doesn't.
  byYield: publicProcedure.query(async () => {
    return snapshotQuery('stablecoins:byYield', 10 * 60 * 1000, async () => {
      const { getStablecoinYields } = await import('../services/defillama-yields');
      const cat = await getMergedCatalogue();
      const yields = await getStablecoinYields().catch(() => ({} as Record<string, any>));
      const ranked = await snapshotQuery('safety:ranked', 60 * 60 * 1000, async () => {
        const { buildSafetyRanked } = await import('../services/safety');
        return buildSafetyRanked(await getMergedCatalogue());
      });
      const gradeByTicker = new Map(ranked.coins.map((c) => [c.ticker.toUpperCase(), c.grade]));
      const out: Array<{
        ticker: string; name: string; imageUrl: string; marketCap: number;
        native: boolean; defiApy: number | null; poolCount: number;
        topPool: { project: string; chain: string } | null;
        tier: YieldTier; mode: 'hold' | 'deposit'; risk: YieldRisk; grade: string; sortApy: number;
      }> = [];
      for (const c of cat) {
        const y = (yields as Record<string, any>)[c.ticker.toUpperCase()];
        const native = isNativeYieldBearing(c);
        const defiApy = y?.bestApy || 0;
        if (!native && !(defiApy > 0)) continue;
        const cls = classifyYield({ native, defiApy, poolCount: y?.poolCount || 0 });
        out.push({
          ticker: c.ticker, name: c.name, imageUrl: c.imageUrl, marketCap: c.marketCap || 0,
          native, defiApy: defiApy > 0 ? defiApy : null, poolCount: y?.poolCount || 0,
          topPool: y?.topPool ? { project: y.topPool.project, chain: y.topPool.chain } : null,
          tier: cls.tier, mode: cls.mode, risk: cls.risk,
          grade: gradeByTicker.get(c.ticker.toUpperCase()) ?? 'UNRATED',
          // native coins represent the ~T-bill rate (~5%); deposit coins use best APY.
          sortApy: native ? 5 : defiApy,
        });
      }
      out.sort((a, b) => b.sortApy - a.sortApy);
      const tierCounts: Record<YieldTier, number> = { tbill: 0, sustainable: 0, elevated: 0, speculative: 0 };
      for (const c of out) tierCounts[c.tier]++;
      return { coins: out.slice(0, 150), total: out.length, tierCounts, updatedAt: new Date().toISOString() };
    });
  }),

  // Stablecoin landscape by backing model — powers /backing. One model per coin,
  // so counts AND totals are exact.
  byBacking: publicProcedure.query(async () => {
    return snapshotQuery('stablecoins:byBacking', 5 * 60 * 1000, async () => {
      const cat = await getMergedCatalogue();
      const map = new Map<string, { type: BackingType; count: number; mcap: number; coins: { ticker: string; imageUrl: string; marketCap: number }[] }>();
      for (const c of cat) {
        const type = normalizeBacking(c.backingType);
        let e = map.get(type);
        if (!e) { e = { type, count: 0, mcap: 0, coins: [] }; map.set(type, e); }
        e.count++;
        e.mcap += c.marketCap || 0;
        e.coins.push({ ticker: c.ticker, imageUrl: c.imageUrl, marketCap: c.marketCap || 0 });
      }
      const types = [...map.values()]
        .map((e) => ({
          type: e.type,
          count: e.count,
          totalMarketCap: Math.round(e.mcap),
          topCoins: e.coins.sort((a, b) => b.marketCap - a.marketCap).slice(0, 6).map((c) => ({ ticker: c.ticker, imageUrl: c.imageUrl })),
        }))
        .sort((a, b) => b.totalMarketCap - a.totalMarketCap);
      return { types, updatedAt: new Date().toISOString() };
    });
  }),

  backingDetail: publicProcedure
    .input(z.object({ type: z.string().min(1).max(40) }))
    .query(async ({ input }) => {
      const target = normalizeBacking(input.type);
      return snapshotQuery(`stablecoins:backingDetail:${target}`, 10 * 60 * 1000, async () => {
        const cat = await getMergedCatalogue();
        const ranked = await snapshotQuery('safety:ranked', 60 * 60 * 1000, async () => {
          const { buildSafetyRanked } = await import('../services/safety');
          return buildSafetyRanked(await getMergedCatalogue());
        });
        const gradeByTicker = new Map(ranked.coins.map((c) => [c.ticker.toUpperCase(), { grade: c.grade, overall: c.overall }]));
        const onType = cat.filter((c) => normalizeBacking(c.backingType) === target);
        if (onType.length === 0) return null;
        const coins = onType
          .map((c) => {
            const g = gradeByTicker.get(c.ticker.toUpperCase());
            return { ticker: c.ticker, name: c.name, imageUrl: c.imageUrl, marketCap: c.marketCap || 0, price: c.price ?? null, grade: g?.grade ?? 'UNRATED', overall: g?.overall ?? null };
          })
          .sort((a, b) => b.marketCap - a.marketCap);
        const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, UNRATED: 0 };
        for (const c of coins) distribution[c.grade] = (distribution[c.grade] || 0) + 1;
        const totalMarketCap = Math.round(coins.reduce((s, c) => s + c.marketCap, 0));
        return { type: target, count: coins.length, totalMarketCap, distribution, coins: coins.slice(0, 150), updatedAt: new Date().toISOString() };
      });
    }),

  // Safety Score for a single coin — powers the coin detail page panel. Resolves
  // the coin from the cached canonical catalogue + its reserve snapshot, so it's
  // cheap (no extra catalogue query). Returns null for an unknown ticker.
  getSafetyScore: publicProcedure
    .input(z.object({ ticker: z.string().max(40) }))
    .query(async ({ input }) => {
      const t = input.ticker.trim().toUpperCase();
      if (!t) return null;
      return snapshotQuery(`safety:coin:${t}`, 30 * 60 * 1000, async () => {
        const catalogue = await getMergedCatalogue();
        const coin = catalogue.find((c) => c.ticker.toUpperCase() === t);
        if (!coin) return null;
        const { readReserves } = await import('../services/reserves');
        const { scoreLiveCoin } = await import('../services/safety');
        const { snapshot } = await readReserves(t);
        return { ticker: coin.ticker, name: coin.name, marketCap: coin.marketCap, safety: scoreLiveCoin(coin, snapshot) };
      });
    }),

  // Reserve composition snapshot for a single ticker. Returns null inside the
  // payload (not a thrown error) when we have no snapshot yet — the UI panel
  // renders an explanatory "no data" state in that case rather than erroring.
  getReserves: publicProcedure
    .input(z.object({ ticker: z.string() }))
    .query(async ({ input }) => {
      const { readReserves, RESERVE_COVERAGE_TICKERS } = await import('../services/reserves');
      // Resolve slug → ticker so /stablecoins/tether (slug) works the same
      // as /stablecoins/USDT (ticker).
      const db = await getDb();
      let resolvedTicker = input.ticker.toUpperCase();
      if (db) {
        const raw = (input.ticker ?? '').trim();
        const upper = raw.toUpperCase();
        const lower = raw.toLowerCase();
        const rows = await db
          .select({ ticker: publicStablecoins.ticker, live: publicStablecoins.live, marketCap: publicStablecoins.marketCap })
          .from(publicStablecoins)
          .where(
            or(
              eq(publicStablecoins.ticker, upper),
              eq(publicStablecoins.coingeckoId, lower),
              eq(publicStablecoins.coingeckoId, raw),
              eq(publicStablecoins.id, raw),
              eq(publicStablecoins.id, lower),
            ),
          );
        const sorted = [...rows].sort((a: any, b: any) => {
          const live = (b.live ?? 0) - (a.live ?? 0);
          if (live !== 0) return live;
          return (Number(b.marketCap ?? 0) || 0) - (Number(a.marketCap ?? 0) || 0);
        });
        if (sorted[0]?.ticker) resolvedTicker = sorted[0].ticker;
      }
      const { snapshot, reservesSyncedAt } = await readReserves(resolvedTicker);
      return {
        ticker: resolvedTicker,
        snapshot,
        reservesSyncedAt: reservesSyncedAt ? reservesSyncedAt.toISOString() : null,
        coverageTickers: RESERVE_COVERAGE_TICKERS,
      };
    }),

  getPriceHistory: publicProcedure
    .input(z.object({
      ticker: z.string(),
      days: z.enum(['7', '30', '90', '365'])
    }))
    .query(async ({ input }) => {
      const { fetchPriceHistory } = await import('../services/price-history');
      const db = await getDb();
      let coingeckoId: string | null = null;
      let resolvedTicker = input.ticker.toUpperCase();
      if (db) {
        // The listing builds detail URLs from coingeckoId (slug=tether), but
        // some entry points pass the actual ticker (USDT). Resolve both.
        const raw = (input.ticker ?? '').trim();
        const upper = raw.toUpperCase();
        const lower = raw.toLowerCase();
        const rows = await db
          .select({ ticker: publicStablecoins.ticker, coingeckoId: publicStablecoins.coingeckoId, live: publicStablecoins.live, marketCap: publicStablecoins.marketCap })
          .from(publicStablecoins)
          .where(
            or(
              eq(publicStablecoins.ticker, upper),
              eq(publicStablecoins.coingeckoId, lower),
              eq(publicStablecoins.coingeckoId, raw),
              eq(publicStablecoins.id, raw),
              eq(publicStablecoins.id, lower),
            ),
          );
        const sorted = [...rows].sort((a: any, b: any) => {
          const live = (b.live ?? 0) - (a.live ?? 0);
          if (live !== 0) return live;
          return (Number(b.marketCap ?? 0) || 0) - (Number(a.marketCap ?? 0) || 0);
        });
        const row = sorted[0];
        coingeckoId = row?.coingeckoId ?? null;
        if (row?.ticker) resolvedTicker = row.ticker;
      }
      return fetchPriceHistory(resolvedTicker, parseInt(input.days, 10), coingeckoId);
    }),

  /**
   * Returns 7-day price sparkline values per ticker, for the MINI-CHARTS view.
   * Looks up the coingeckoId for each ticker then calls the price-history
   * orchestrator. Cached via the orchestrator's own 5-min TTL.
   */
  getSparklineBatch: publicProcedure
    .input(z.object({ tickers: z.array(z.string()).max(80) }))
    .query(async ({ input }) => {
      if (input.tickers.length === 0) return {} as Record<string, number[]>;
      const upper = input.tickers.map(t => t.toUpperCase());

      // Single snapshot of all sparklines (built from the cached DB column).
      // Re-built at most once every 5 min; served instantly otherwise.
      const all = await snapshotQuery<Record<string, number[]>>(
        'coins:sparklinesAll',
        5 * 60 * 1000,
        async () => {
          const db = await getDb();
          const map: Record<string, number[]> = {};
          if (db) {
            const rows = await db
              .select({ ticker: publicStablecoins.ticker, sparkline: publicStablecoins.sparkline })
              .from(publicStablecoins)
              .where(eq(publicStablecoins.live, 1));
            for (const r of rows) {
              if (!r.sparkline) continue;
              try {
                const parsed = JSON.parse(r.sparkline);
                if (Array.isArray(parsed)) {
                  map[(r.ticker || '').toUpperCase()] = parsed
                    .map((v: any) => Number(v))
                    .filter((n: number) => Number.isFinite(n));
                }
              } catch {
                // ignore malformed rows
              }
            }
          }
          return map;
        },
      );

      const out: Record<string, number[]> = {};
      for (const t of upper) out[t] = all[t] ?? [];
      return out;
    }),

  /**
   * 30-day total stablecoin mcap sparkline.
   *
   * Reads daily snapshots from `stablecoin_mcap_history` (populated 00:05
   * UTC by the scheduler) and SUMs per day. Returns the last N daily
   * totals as a number array — the dark "TOTAL STABLECOIN MCAP" hero card
   * uses this for the inline chart.
   *
   * Before this endpoint shipped, MobileStablecoins.PulseHero passed an
   * empty `mcapSpark` array which fell back to `[1,1,1,1,1]` and rendered
   * a dead flat line (Josh 2026-05-28: "why is the bar on top stbale coin
   * mcap totally flat?"). With real daily snapshots the sparkline reflects
   * actual movement — total stablecoin mcap moves ~0.5-2% daily, fully
   * visible once min/max-scaled.
   */
  getTotalMcapSparkline: publicProcedure
    .input(z.object({ days: z.number().int().min(2).max(90).default(30) }).optional())
    .query(async ({ input }) => {
      const days = input?.days ?? 30;
      return snapshotQuery<number[]>(
        `totalMcap:spark:${days}`,
        15 * 60 * 1000,
        async () => {
          const db = await getDb();
          if (!db) return [] as number[];
          try {
            const result = await db.execute<any>(sql`
              SELECT day, SUM(mcap_usd) AS total
              FROM stablecoin_mcap_history
              WHERE day >= (CURRENT_DATE - (${days}::int - 1))
              GROUP BY day
              ORDER BY day ASC
            `);
            const rows = (result as any).rows ?? result ?? [];
            return rows
              .map((r: any) => Number(r.total))
              .filter((n: number) => Number.isFinite(n) && n > 0);
          } catch (err) {
            console.error('[totalMcapSpark] query failed:', err);
            return [] as number[];
          }
        }
      );
    }),

  /**
   * Top 10 holder concentration (and v1 corridor approximation) for the top
   * stablecoins by market cap. Gated on BITQUERY_API_KEY; returns an empty
   * map until the env var is set on the deploy.
   *
   * Cached 24h (holders) / 1h (corridor) via cachedQuery.
   */
  getBitqueryData: publicProcedure.query(async () => {
    const { fetchTopHolders, fetchTopCorridor, bitqueryEnabled } = await import('../services/bitquery');
    if (!bitqueryEnabled()) return { holders: {}, corridors: {} };

    return snapshotQuery(
      'bitquery:topMcap50',
      24 * 60 * 60 * 1000,
      async () => {
        const db = await getDb();
        if (!db) return { holders: {}, corridors: {} };

        // Top 50 by mcap. Need contracts (held in `contractAddresses` JSON)
        // so we can only meaningfully query coins with at least one mainnet
        // contract on Ethereum, BSC, Polygon, or Tron.
        const rows = await db
          .select({
            ticker: publicStablecoins.ticker,
            marketCap: publicStablecoins.marketCap,
            totalSupply: publicStablecoins.totalSupply,
            contractAddresses: publicStablecoins.contractAddresses,
          })
          .from(publicStablecoins)
          .where(eq(publicStablecoins.live, 1));
        const top = rows
          .map(r => ({ ...r, mcap: parseFloat(r.marketCap || '0') || 0 }))
          .sort((a, b) => b.mcap - a.mcap)
          .slice(0, 50);

        const holders: Record<string, any> = {};
        const corridors: Record<string, any> = {};
        await Promise.all(top.map(async (r) => {
          let contractsByChain: Record<string, string> | null = null;
          try {
            const parsed = JSON.parse(r.contractAddresses || '{}');
            if (parsed && typeof parsed === 'object') contractsByChain = parsed;
          } catch {}
          if (!contractsByChain) return;

          const pick = (network: 'ethereum' | 'bsc' | 'matic' | 'tron', keys: string[]): string | null => {
            for (const k of keys) {
              if (contractsByChain![k]) return contractsByChain![k];
            }
            return null;
          };
          const candidates: { network: 'ethereum' | 'bsc' | 'matic' | 'tron'; contract: string }[] = [];
          const eth = pick('ethereum', ['Ethereum', 'ethereum', 'ETH']);
          if (eth) candidates.push({ network: 'ethereum', contract: eth });
          const bsc = pick('bsc', ['BSC', 'bsc', 'Binance Smart Chain']);
          if (bsc) candidates.push({ network: 'bsc', contract: bsc });
          const pol = pick('matic', ['Polygon', 'polygon', 'MATIC']);
          if (pol) candidates.push({ network: 'matic', contract: pol });
          const tron = pick('tron', ['Tron', 'tron', 'TRX']);
          if (tron) candidates.push({ network: 'tron', contract: tron });

          if (candidates.length === 0) return;
          const primary = candidates[0];
          const totalSupply = parseFloat(r.totalSupply || '0') || 0;

          const [h, c] = await Promise.all([
            fetchTopHolders({ ticker: r.ticker, network: primary.network, contract: primary.contract, totalSupply }),
            fetchTopCorridor({ ticker: r.ticker, network: primary.network, contract: primary.contract }),
          ]);
          if (h) holders[r.ticker.toUpperCase()] = h;
          if (c) corridors[r.ticker.toUpperCase()] = c;
        }));

        return { holders, corridors };
      },
    );
  }),

  /**
   * Watchlist procedures (Privy-auth-gated). When the user isn't signed in we
   * return an empty list / no-op so the client-side localStorage fallback
   * remains the source of truth. Once signed in, the server becomes
   * authoritative.
   */
  watchlistMine: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.privyUser || ctx.privyUser.internalId < 0) return [] as string[];
    const db = await getDb();
    if (!db) return [];
    const rows = await db
      .select({ coinId: userWatchlists.coinId })
      .from(userWatchlists)
      .where(eq(userWatchlists.userId, ctx.privyUser.internalId));
    return rows.map(r => r.coinId);
  }),

  watchlistToggle: publicProcedure
    .input(z.object({ coinId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.privyUser || ctx.privyUser.internalId < 0) {
        return { ok: false, reason: 'not_signed_in' as const };
      }
      const db = await getDb();
      if (!db) return { ok: false, reason: 'db_unavailable' as const };

      const existing = await db
        .select({ id: userWatchlists.id })
        .from(userWatchlists)
        .where(and(
          eq(userWatchlists.userId, ctx.privyUser.internalId),
          eq(userWatchlists.coinId, input.coinId),
        ))
        .limit(1);

      if (existing.length > 0) {
        await db.delete(userWatchlists).where(eq(userWatchlists.id, existing[0].id));
        return { ok: true, watched: false };
      }
      await db.insert(userWatchlists).values({
        userId: ctx.privyUser.internalId,
        coinId: input.coinId,
      });
      return { ok: true, watched: true };
    }),

  getByTicker: publicProcedure
    .input(z.object({ ticker: z.string() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error('Database not available');

      // The Stablecoins listing page builds detail links from the CoinGecko
      // ID (e.g. /stablecoins/tether), but other entry points use the actual
      // ticker (USDT). Resolve both forms here so the detail page works
      // regardless of which link the user clicked. Lookup order:
      //   1. ticker exact (case-insensitive)
      //   2. coingeckoId exact (the slug used in URLs)
      //   3. id exact
      // Within each match set we prefer live=1, then highest marketCap.
      const raw = (input.ticker ?? '').trim();
      const upper = raw.toUpperCase();
      const lower = raw.toLowerCase();

      const candidates = await db.select().from(publicStablecoins).where(
        or(
          eq(publicStablecoins.ticker, upper),
          eq(publicStablecoins.coingeckoId, lower),
          eq(publicStablecoins.coingeckoId, raw),
          eq(publicStablecoins.id, raw),
          eq(publicStablecoins.id, lower),
        ),
      );

      // Sort: live=1 first, then highest marketCap as a tiebreaker.
      const sorted = [...candidates].sort((a: any, b: any) => {
        const liveDelta = (b.live ?? 0) - (a.live ?? 0);
        if (liveDelta !== 0) return liveDelta;
        const aMcap = Number(a.marketCap ?? 0) || 0;
        const bMcap = Number(b.marketCap ?? 0) || 0;
        return bMcap - aMcap;
      });
      const c = sorted[0] ?? null;

      if (!c) return null;

      // CANONICAL MERGE (see note near collapseToCanonical): the detail page
      // must show the asset's FULL chain + contract footprint, not just the
      // primary row's. Aggregate across every same-symbol deployment that the
      // lookup pulled in ("DAI on PulseChain" + "Dai" -> one DAI on all chains).
      const ck = canonicalKey(c.ticker, c.coingeckoId);
      const sameAsset = candidates.filter(
        (x: any) => canonicalKey(x.ticker, x.coingeckoId) === ck,
      );
      const merged = mergeAssetRows(sameAsset);
      const mergedChains = merged?.chains ?? parseBlockchainField(c.blockchains);
      const mergedContracts = merged?.contracts ?? [];

      return {
        id: c.id,
        ticker: c.ticker,
        name: c.name || c.ticker,
        coinGeckoId: c.coingeckoId || null,
        defiLlamaId: c.defillamaId || null,
        price: c.price ? c.price.toString() : null,
        marketCap: c.marketCap ? c.marketCap.toString() : null,
        volume24h: c.volume24h ? c.volume24h.toString() : null,
        circulatingSupply: c.circulatingSupply ? c.circulatingSupply.toString() : null,
        totalSupply: c.totalSupply ? c.totalSupply.toString() : null,
        priceChangePercentage24h: c.change24h ? c.change24h.toString() : null,
        imageUrl: c.image || null,
        backingType: c.backingType || null,
        targetCurrency: c.pegCurrency || null,
        country: c.country || null,
        continent: c.continent || null,
        blockchains: mergedChains.join(','),
        pegDeviation: 0,
        pegStabilityScore: 0,
        lastUpdated: c.updatedAt ? c.updatedAt.toISOString() : null,
        issuer: coalesceIssuer(sameAsset, c.ticker),
        description: c.description || null,
        website: c.website || null,
        whitepaper: c.whitepaper || null,
        auditUrl: c.auditUrl || null,
        twitter: c.twitterUrl || null,
        linkedinUrl: c.linkedinUrl || null,
        telegram: c.telegramUrl || null,
        discordUrl: c.discordUrl || null,
        githubUrl: c.githubUrl || null,
        mediumUrl: c.mediumUrl || null,
        // CANONICAL MERGE: aggregated across all same-ticker deployments.
        contractAddresses: mergedContracts,
        regulatoryStatus: c.regulatoryStatus || null,
        licenseType: c.licenseType || null,
        licensingAuthority: c.licensingAuthority || null,
        licenseNumber: c.licenseNumber || null,
        registrationNumber: c.registrationNumber || null,
        businessType: c.businessType || null,
        entityType: c.entityType || null,
        corporateAddress: c.corporateAddress || null,
        bankingPartners: c.bankingPartners || null,
        auditFrequency: c.auditFrequency || null,
        auditor: c.auditor || null,
        insuranceCoverage: c.insuranceCoverage || null,
        redemptionTime: c.redemptionTime || null,
      };
    }),

  getBySlug: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error('Database not available');

      // CANONICAL MERGE: fetch every live deployment for this ticker (no
      // limit-1) and collapse to one asset — see mergeAssetRows / the note
      // near collapseToCanonical. Never re-add .limit(1) here; it silently
      // drops the asset's other chains and re-introduces the duplicate bug.
      const rows = await db.select().from(publicStablecoins)
        .where(and(eq(publicStablecoins.ticker, input.slug.toUpperCase()), eq(publicStablecoins.live, 1)));
      const merged = mergeAssetRows(rows);
      const c = merged?.primary ?? null;

      if (!c) return null;
      const mergedChains = merged?.chains ?? parseBlockchainField(c.blockchains);
      const mergedContracts = merged?.contracts ?? [];

      return {
        id: c.id,
        ticker: c.ticker,
        name: c.name || c.ticker,
        coinGeckoId: c.coingeckoId || null,
        defiLlamaId: c.defillamaId || null,
        price: c.price ? parseFloat(c.price) : null,
        marketCap: c.marketCap ? parseFloat(c.marketCap) : null,
        volume24h: c.volume24h ? parseFloat(c.volume24h) : null,
        circulatingSupply: c.circulatingSupply ? parseFloat(c.circulatingSupply) : null,
        totalSupply: c.totalSupply ? parseFloat(c.totalSupply) : null,
        priceChangePercentage24h: c.change24h ? parseFloat(c.change24h) : null,
        imageUrl: c.image || null,
        backingType: c.backingType || null,
        targetCurrency: c.pegCurrency || null,
        country: c.country || null,
        continent: c.continent || null,
        blockchain: mergedChains,
        pegDeviation: 0,
        pegStabilityScore: 0,
        lastUpdated: c.updatedAt ? c.updatedAt.toISOString() : null,
        issuer: coalesceIssuer(rows, c.ticker),
        description: c.description || null,
        websiteUrl: c.website || null,
        whitepaperUrl: c.whitepaper || null,
        auditUrl: c.auditUrl || null,
        twitterUrl: c.twitterUrl || null,
        linkedinUrl: c.linkedinUrl || null,
        telegramUrl: c.telegramUrl || null,
        discordUrl: c.discordUrl || null,
        githubUrl: c.githubUrl || null,
        mediumUrl: c.mediumUrl || null,
        // CANONICAL MERGE: aggregated across all same-ticker deployments.
        contractAddresses: mergedContracts,
        regulatoryStatus: c.regulatoryStatus || null,
        licenseType: c.licenseType || null,
        licensingAuthority: c.licensingAuthority || null,
        licenseNumber: c.licenseNumber || null,
        registrationNumber: c.registrationNumber || null,
        businessType: c.businessType || null,
        entityType: c.entityType || null,
        corporateAddress: c.corporateAddress || null,
        bankingPartners: c.bankingPartners || null,
        auditFrequency: c.auditFrequency || null,
        auditor: c.auditor || null,
        insuranceCoverage: c.insuranceCoverage || null,
        redemptionTime: c.redemptionTime || null,
      };
    }),

  detail: publicProcedure
    .input(z.object({ ticker: z.string() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error('Database not available');

      // CANONICAL MERGE: fetch every live deployment for this ticker (no
      // limit-1) and collapse to one asset — see mergeAssetRows / the note
      // near collapseToCanonical. Never re-add .limit(1) here; it silently
      // drops the asset's other chains and re-introduces the duplicate bug.
      const rows = await db.select().from(publicStablecoins)
        .where(and(eq(publicStablecoins.ticker, input.ticker.toUpperCase()), eq(publicStablecoins.live, 1)));
      const merged = mergeAssetRows(rows);
      const c = merged?.primary ?? null;

      if (!c) throw new Error('Stablecoin not found');
      const mergedChains = merged?.chains ?? parseBlockchainField(c.blockchains);
      const mergedContracts = merged?.contracts ?? [];

      return {
        id: c.id,
        ticker: c.ticker,
        name: c.name || c.ticker,
        coinGeckoId: c.coingeckoId || null,
        defiLlamaId: c.defillamaId || null,
        price: c.price ? parseFloat(c.price) : null,
        marketCap: c.marketCap ? parseFloat(c.marketCap) : null,
        volume24h: c.volume24h ? parseFloat(c.volume24h) : null,
        circulatingSupply: c.circulatingSupply ? parseFloat(c.circulatingSupply) : null,
        totalSupply: c.totalSupply ? parseFloat(c.totalSupply) : null,
        priceChangePercentage24h: c.change24h ? parseFloat(c.change24h) : null,
        imageUrl: c.image || null,
        backingType: c.backingType || null,
        targetCurrency: c.pegCurrency || null,
        country: c.country || null,
        continent: c.continent || null,
        blockchain: mergedChains,
        pegDeviation: 0,
        pegStabilityScore: 0,
        lastUpdated: c.updatedAt ? c.updatedAt.toISOString() : null,
        issuer: coalesceIssuer(rows, c.ticker),
        description: c.description || null,
        websiteUrl: c.website || null,
        whitepaperUrl: c.whitepaper || null,
        auditUrl: c.auditUrl || null,
        twitterUrl: c.twitterUrl || null,
        linkedinUrl: c.linkedinUrl || null,
        telegramUrl: c.telegramUrl || null,
        discordUrl: c.discordUrl || null,
        githubUrl: c.githubUrl || null,
        mediumUrl: c.mediumUrl || null,
        // CANONICAL MERGE: aggregated across all same-ticker deployments.
        contractAddresses: mergedContracts,
        regulatoryStatus: c.regulatoryStatus || null,
        licenseType: c.licenseType || null,
        licensingAuthority: c.licensingAuthority || null,
        licensingAuthorityWebsite: c.licensingAuthorityWebsite || null,
        licenseNumber: c.licenseNumber || null,
        registrationNumber: c.registrationNumber || null,
        businessType: c.businessType || null,
        entityType: c.entityType || null,
        corporateAddress: c.corporateAddress || null,
        bankingPartners: c.bankingPartners || null,
        auditFrequency: c.auditFrequency || null,
        auditor: c.auditor || null,
        insuranceCoverage: c.insuranceCoverage || null,
        redemptionTime: c.redemptionTime || null,
      };
    }),

  history: publicProcedure
    .input(z.object({ coinGeckoId: z.string(), days: z.number().optional().default(7) }))
    .query(async () => {
      return { prices: [], market_caps: [], total_volumes: [] };
    }),

  getPrices: publicProcedure.query(async () => {
    // 5-minute in-memory cache — stablecoin prices barely move that fast
    const now = Date.now();
    const PRICES_TTL = 5 * 60_000;
    const cache = (global as any).__pricesCache as { data: any[]; fetchedAt: number } | undefined;
    if (cache && now - cache.fetchedAt < PRICES_TTL) return cache.data;

    const db = await getDb();
    if (!db) return [];

    // Select only the fields needed by the frontend (drops 40+ unused columns)
    // Limit to top 100 by market cap — the homepage ticker only shows top coins
    const coins = await db
      .select({
        id: publicStablecoins.id,
        coingeckoId: publicStablecoins.coingeckoId,
        ticker: publicStablecoins.ticker,
        name: publicStablecoins.name,
        price: publicStablecoins.price,
        marketCap: publicStablecoins.marketCap,
        volume24h: publicStablecoins.volume24h,
        change24h: publicStablecoins.change24h,
        image: publicStablecoins.image,
        sparkline: publicStablecoins.sparkline,
      })
      .from(publicStablecoins)
      .where(eq(publicStablecoins.live, 1))
      .orderBy(desc(publicStablecoins.marketCap)); // No limit — featured tickers may have NULL marketCap and would be excluded by a LIMIT

    const result = coins.map(c => ({
      id: c.coingeckoId || c.ticker.toLowerCase(),
      coingeckoId: c.coingeckoId,
      symbol: c.ticker,
      name: c.name || c.ticker,
      current_price: c.price ? parseFloat(c.price.toString()) : null,
      market_cap: c.marketCap ? parseFloat(c.marketCap.toString()) : null,
      total_volume: c.volume24h ? parseFloat(c.volume24h.toString()) : null,
      price_change_percentage_24h: c.change24h ? parseFloat(c.change24h.toString()) : null,
      image: c.image || null,
      sparkline: c.sparkline ? (() => { try { return JSON.parse(c.sparkline!) as number[]; } catch { return null; } })() : null,
    }));

    (global as any).__pricesCache = { data: result, fetchedAt: now };
    return result;
  }),

  getArbitrageOpportunities: publicProcedure.query(async () => {
    return { triangular: [], crossExchange: [], lastUpdated: new Date().toISOString() };
  }),

  // Returns a flat ticker -> { bestApy, medianApy, poolCount, topPool } map.
  // The Stablecoins page merges this in client-side to display a Yield column
  // without making the marketData payload heavier for users who don't need it.
  getYields: publicProcedure.query(async () => {
    try {
      return await snapshotQuery('coins:yields', 30 * 60 * 1000, async () => {
        const { getStablecoinYields } = await import('../services/defillama-yields');
        return getStablecoinYields();
      });
    } catch (err) {
      console.warn('[stablecoins.getYields] failed:', err);
      return {};
    }
  }),

  getSparklines: publicProcedure
    .input(z.object({ coinGeckoIds: z.array(z.string()) }))
    .query(async ({ input }) => {
      // First try to serve from DB cache (fast, no external API call)
      const db = await getDb();
      const sparklineData: Record<string, number[]> = {};

      if (db && input.coinGeckoIds.length > 0) {
        const rows = await db
          .select({ coingeckoId: publicStablecoins.coingeckoId, sparkline: publicStablecoins.sparkline })
          .from(publicStablecoins)
          .where(eq(publicStablecoins.live, 1));

        for (const row of rows) {
          if (row.coingeckoId && row.sparkline && input.coinGeckoIds.includes(row.coingeckoId)) {
            try {
              const parsed = JSON.parse(row.sparkline) as number[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                sparklineData[row.coingeckoId] = parsed;
              }
            } catch { /* ignore parse errors */ }
          }
        }
      }

      // For any IDs not found in DB, fall back to live CoinGecko (rate-limited)
      const missing = input.coinGeckoIds.filter(id => !sparklineData[id]);
      if (missing.length > 0) {
        const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY;
        for (const coinId of missing) {
          try {
            const url = `https://pro-api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=7&interval=daily`;
            const response = await fetch(url, {
              headers: {
                'Accept': 'application/json',
                ...(COINGECKO_API_KEY ? { 'x-cg-pro-api-key': COINGECKO_API_KEY } : {}),
              },
              signal: AbortSignal.timeout(8000),
            });
            if (response.ok) {
              const data = await response.json();
              if (data.prices && Array.isArray(data.prices)) {
                sparklineData[coinId] = data.prices.map((p: [number, number]) => p[1]);
              }
            }
          } catch (error) {
            console.error(`Failed to fetch sparkline for ${coinId}:`, error);
          }
        }
      }

      return sparklineData;
    }),

  getDetails: publicProcedure
    .input(z.object({ coinId: z.string() }))
    .query(async ({ input }) => {
      const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY;
      if (!COINGECKO_API_KEY) {
        console.error('[CoinGecko] API key not configured');
        return { platforms: {}, links: {}, description: null };
      }

      try {
        const url = `https://pro-api.coingecko.com/api/v3/coins/${input.coinId}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`;
        const response = await fetch(url, {
          headers: { 'x-cg-pro-api-key': COINGECKO_API_KEY },
          signal: AbortSignal.timeout(8000),
        });

        if (!response.ok) {
          console.error(`[CoinGecko] Details error: ${response.status}`);
          return { platforms: {}, links: {}, description: null };
        }

        const data = await response.json();
        
        const platforms: Record<string, string> = {};
        if (data.platforms) {
          for (const [chain, value] of Object.entries(data.platforms)) {
            if (value && typeof value === 'object' && 'contract_address' in value) {
              platforms[chain] = (value as { contract_address: string }).contract_address;
            } else if (typeof value === 'string') {
              platforms[chain] = value;
            }
          }
        }
        
        return {
          platforms,
          links: data.links || {},
          description: data.description?.en || null,
        };
      } catch (error) {
        console.error(`[CoinGecko] Details fetch error:`, error);
        return { platforms: {}, links: {}, description: null };
      }
    }),

  // Aggregate counts/sums computed live from publicStablecoins. Replaces the
  // legacy getSeraStats procedure which used to read from a Puppeteer-scraped
  // seraStats table. The Stablecoins page only reads `totalCount` directly;
  // licensed/fiat/backing splits are computed client-side from the marketData
  // payload, so this procedure intentionally returns the minimum needed.
  getOverviewStats: publicProcedure
    .input(z.object({ region: z.string().optional() }).optional().default({}))
    .query(async ({ input }) => {
      const region = (input.region || 'all').toLowerCase();

      // CANONICAL COUNT — derive from the SAME merged catalogue the directory
      // renders, so the headline number always equals the number of distinct
      // assets we track. NEVER swap this back to a raw COUNT(*)/SUM over
      // publicStablecoins: that counts every chain/bridge deployment and
      // inflates both the count and the market cap (USDT alone is ~4 rows,
      // each carrying the full parent mcap). See getMergedCatalogue / the
      // CANONICAL MERGE note. This is the product's foundation — keep it right.
      //
      // 2026-05-26: removed the `!s.dormant` filter that previously gated
      // this tile to "active only". The dormant heuristic catches a lot of
      // legit low-volume coins by design — regional EM stables, OTC-only
      // institutional RWAs whose ticker isn't in RWA_OTC_TICKERS yet,
      // manual-curated entries with no upstream volume data — and the
      // headline tile was reading ~80 short of the actual catalogue. The
      // table can still filter dormant for UX (status chip); the headline
      // count answers "how many do we track", which is the canonical set.
      // Mcap/volume aggregates similarly reflect the whole canonical set
      // (dormant rows usually have $0 vol so the volume number barely moves;
      // the mcap reflects every tracked asset's reported size).
      const catalogue = await getMergedCatalogue();
      const scoped = region === 'all'
        ? catalogue
        : catalogue.filter((s) => {
            const c = (s.continent || '').toLowerCase();
            if (c === region) return true;
            // 'latam' and 'south america' are the same region.
            if (region === 'latam') return c === 'latam' || c === 'south america';
            return false;
          });

      const totalCount = scoped.length;
      const totalMarketCap = scoped.reduce((sum, s) => sum + (s.marketCap || 0), 0);
      const totalVolume24h = scoped.reduce((sum, s) => sum + (s.volume24h || 0), 0);

      // Backing buckets — counted from the SAME `scoped` set as totalCount
      // so the tile's "Fiat-backed X + Crypto-backed Y = totalCount"
      // identity holds. Same normalisation as the client backingCounts in
      // Stablecoins.tsx (PR #80): TBILL / Treasury / NULL → fiat;
      // Algorithmic / Hybrid → crypto. Commodity is policy-excluded.
      //
      // Previously fiat/crypto were 0 placeholders; the client derived them
      // from a separate filtered list (excluded dormant rows), producing
      // a ~35-row gap with totalCount. Computing here against `scoped`
      // closes that. Josh 2026-05-27: "297+175 doesnt match 500+".
      let fiatCount = 0, cryptoCount = 0;
      for (const c of scoped) {
        const bt = (c.backingType || '').toLowerCase();
        if (!bt)                                              { fiatCount++; continue; }
        if (bt.includes('crypto'))                            { cryptoCount++; continue; }
        if (bt.includes('algorithmic') || bt.includes('algo')) { cryptoCount++; continue; }
        if (bt.includes('hybrid'))                            { cryptoCount++; continue; }
        // Everything else (fiat / tbill / treasury / unknown) → fiat
        fiatCount++;
      }

      return {
        region,
        totalCount,
        totalMarketCap,
        totalVolume24h,
        // Backing breakdown — guaranteed to sum to totalCount.
        fiat: fiatCount,
        crypto: cryptoCount,
        // Legacy fields at zero for client back-compat. Page reads
        // totalCount + fiat + crypto from here; rest derived client-side.
        licensed: 0,
        sandbox: 0,
        unlicensed: 0,
        commodity: 0,
        hybrid: 0,
        marketCap: `$${formatLarge(totalMarketCap)}`,
        volume24h: `$${formatLarge(totalVolume24h)}`,
        syncedAt: new Date(),
      };
    }),

  adminPopulateAndSync: adminProcedure.mutation(async () => {
    const { STABLECOIN_COINGECKO_MAP } = await import('../services/coingecko');
    const { syncStablecoinMarketData } = await import('../services/sync-stablecoins');
    const db = await getDb();
    if (!db) throw new Error('Database not available');

    const all = await db.select().from(publicStablecoins);
    let populated = 0;

    for (const coin of all) {
      const coingeckoId = STABLECOIN_COINGECKO_MAP[coin.ticker.toUpperCase()];
      if (coingeckoId && !coin.coingeckoId) {
        await db.update(publicStablecoins)
          .set({ coingeckoId })
          .where(eq(publicStablecoins.id, coin.id));
        populated++;
      }
    }

    const syncResult = await syncStablecoinMarketData();
    return { populated, syncResult };
  }),

  // Diagnostic: show DB row + what CoinGecko + DeFiLlama return for a ticker.
  // Used to debug stale/corrupt rows when displayed numbers don't match upstream.
  adminDebugStablecoin: publicProcedure
    .input(z.object({ ticker: z.string() }))
    .query(async ({ input }) => {
      const upper = input.ticker.toUpperCase();
      const db = await getDb();
      if (!db) throw new Error('Database not available');

      const dbRow = await db
        .select()
        .from(publicStablecoins)
        .where(eq(publicStablecoins.ticker, upper))
        .limit(1);

      const env = {
        coingeckoApiKeySet: !!process.env.COINGECKO_API_KEY,
      };

      let cgResult: unknown = null;
      let cgError: string | null = null;
      try {
        const { fetchCoinGeckoStablecoinCatalogue } = await import('../services/coingecko');
        const all = await fetchCoinGeckoStablecoinCatalogue();
        cgResult = all.find(c => (c.symbol || '').toUpperCase() === upper)
          ?? { _meta: `not in CoinGecko response (${all.length} coins returned)` };
      } catch (err) {
        cgError = err instanceof Error ? err.message : String(err);
      }

      let llamaResult: unknown = null;
      let llamaError: string | null = null;
      try {
        const { fetchDefillamaStablecoins } = await import('../services/defillama');
        const all = await fetchDefillamaStablecoins();
        llamaResult = all.find(c => c.symbol.toUpperCase() === upper) ?? { _meta: `not in DeFiLlama response (${all.length} coins returned)` };
      } catch (err) {
        llamaError = err instanceof Error ? err.message : String(err);
      }

      return {
        ticker: upper,
        env,
        db: dbRow[0] ?? null,
        coingecko: { result: cgResult, error: cgError },
        defillama: { result: llamaResult, error: llamaError },
      };
    }),
});

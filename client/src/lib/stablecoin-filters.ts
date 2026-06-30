/**
 * URL-shareable filter state for /stablecoins. Single source of truth so
 * pasting the URL in a fresh tab reproduces the view exactly.
 */

export type StablecoinFilterState = {
  region?: string;
  currency?: string;         // USD | EUR | GBP | BRL | JPY | SGD | CHF | etc.
  network?: string;
  backing?: string;          // fiat | crypto | commodity | algo
  license?: string;          // licensed | unlicensed
  yieldMin?: number;         // 0-20 (% APY)
  yieldMax?: number;         // 0-20 (% APY)
  mcapMin?: number;          // USD (log scale)
  mcapMax?: number;          // USD
  pegDevMaxBps?: number;     // |price-peg| in basis points
  sortField?: string;        // price | marketCap | volume24h | priceChange24h | yield
  sortOrder?: 'asc' | 'desc';
  view?: 'table' | 'cards' | 'minicharts';
  watchlistOnly?: boolean;
  search?: string;
};

const KEY_MAP: Record<keyof StablecoinFilterState, string> = {
  region: 'region',
  currency: 'cur',
  network: 'network',
  backing: 'backing',
  license: 'license',
  yieldMin: 'ymin',
  yieldMax: 'ymax',
  mcapMin: 'mmin',
  mcapMax: 'mmax',
  pegDevMaxBps: 'peg',
  sortField: 'sf',
  sortOrder: 'so',
  view: 'v',
  watchlistOnly: 'w',
  search: 'q',
};

export function encodeFilters(state: StablecoinFilterState): string {
  const params = new URLSearchParams();
  for (const [stateKey, paramKey] of Object.entries(KEY_MAP) as [keyof StablecoinFilterState, string][]) {
    const value = state[stateKey];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean') {
      if (value) params.set(paramKey, '1');
    } else {
      params.set(paramKey, String(value));
    }
  }
  return params.toString();
}

export function decodeFilters(search: string): StablecoinFilterState {
  const params = new URLSearchParams(search);
  const num = (v: string | null) => (v == null ? undefined : Number(v));
  return {
    region:       params.get(KEY_MAP.region)   ?? undefined,
    currency:     params.get(KEY_MAP.currency) ?? undefined,
    network:      params.get(KEY_MAP.network)  ?? undefined,
    backing:      params.get(KEY_MAP.backing)  ?? undefined,
    license:      params.get(KEY_MAP.license)  ?? undefined,
    yieldMin:     num(params.get(KEY_MAP.yieldMin)),
    yieldMax:     num(params.get(KEY_MAP.yieldMax)),
    mcapMin:      num(params.get(KEY_MAP.mcapMin)),
    mcapMax:      num(params.get(KEY_MAP.mcapMax)),
    pegDevMaxBps: num(params.get(KEY_MAP.pegDevMaxBps)),
    sortField:    params.get(KEY_MAP.sortField) ?? undefined,
    sortOrder:    (params.get(KEY_MAP.sortOrder) as 'asc' | 'desc' | null) ?? undefined,
    view:         (params.get(KEY_MAP.view) as 'table' | 'cards' | 'minicharts' | null) ?? undefined,
    watchlistOnly: params.get(KEY_MAP.watchlistOnly) === '1' ? true : undefined,
    search:       params.get(KEY_MAP.search)  ?? undefined,
  };
}

export function syncFiltersToUrl(state: StablecoinFilterState): void {
  if (typeof window === 'undefined') return;
  const qs = encodeFilters(state);
  window.history.replaceState(null, '', qs ? `/stablecoins?${qs}` : '/stablecoins');
}

/** Human-readable labels for active-filter chips. */
export function describeFilter(key: keyof StablecoinFilterState, state: StablecoinFilterState): string | null {
  switch (key) {
    case 'region':       return state.region ? `Region: ${state.region}` : null;
    case 'currency':     return state.currency ? `Currency: ${state.currency}` : null;
    case 'network':      return state.network ? `Chain: ${state.network}` : null;
    case 'backing':      return state.backing ? `Backing: ${state.backing[0].toUpperCase() + state.backing.slice(1)}` : null;
    case 'license':      return state.license ? `License: ${state.license[0].toUpperCase() + state.license.slice(1)}` : null;
    case 'yieldMin':     return state.yieldMin != null ? `Yield ≥ ${state.yieldMin}%` : null;
    case 'yieldMax':     return state.yieldMax != null ? `Yield ≤ ${state.yieldMax}%` : null;
    case 'mcapMin':      return state.mcapMin != null ? `Mcap ≥ ${formatMcap(state.mcapMin)}` : null;
    case 'mcapMax':      return state.mcapMax != null ? `Mcap ≤ ${formatMcap(state.mcapMax)}` : null;
    case 'pegDevMaxBps': return state.pegDevMaxBps != null ? `Peg dev ≤ ${state.pegDevMaxBps}bps` : null;
    case 'watchlistOnly': return state.watchlistOnly ? 'Watchlist only' : null;
    case 'search':       return state.search ? `“${state.search}”` : null;
    default:             return null;
  }
}

function formatMcap(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6)  return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3)  return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

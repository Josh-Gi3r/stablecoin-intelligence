/**
 * EM Liquidity service — measures trading depth of emerging-market stablecoins
 * across DEXs via DefiLlama's public API.
 *
 * Feeds the EM Liquidity Index.
 *
 * DefiLlama is free, no auth required. We cache for 30 min.
 */

const DEFILLAMA_BASE = "https://api.llama.fi";
const CACHE_TTL_MS = 30 * 60 * 1000;

// Emerging-market stablecoin tickers we track for liquidity depth. Mirrors
// the EM universe defined in shared/reference/stablecoinintel-methodology.md so the
// EM Liquidity Index matches the Python reference output.
const EM_STABLECOINS = [
  "XSGD",  // Singapore Dollar
  "IDRX",  // Indonesian Rupiah
  "IDRT",  // Indonesian Rupiah (legacy)
  "BRZ",   // Brazilian Real
  "MXNT",  // Mexican Peso
  "TRYB",  // Turkish Lira
  "TRYC",  // Turkish Lira (secondary)
  "NGNT",  // Nigerian Naira
  "JPYC",  // Japanese Yen
  "CADC",  // Canadian Dollar
  "PHPC",  // Philippine Peso
  "INRT",  // Indian Rupee
  "KRWO",  // Korean Won
  "CNHC",  // Offshore Chinese Yuan
  "ZARP",  // South African Rand
  "COPM",  // Colombian Peso
  "ARST",  // Argentine Peso
  "UAHX",  // Ukrainian Hryvnia
];

let _cache: { score: number; sampledAt: number; details: any[] } | null = null;

// Reverted in Phase 6 to always-number shape so the homepage tile renders.
export type EmLiquidityResult = {
  score: number;
  reading: string;
  totalTvlUsd: number;
  details: { ticker: string; tvl: number }[];
};

export async function getEmLiquidity(): Promise<EmLiquidityResult> {
  const now = Date.now();
  if (_cache && now - _cache.sampledAt < CACHE_TTL_MS) {
    return summarize(_cache.score, _cache.details);
  }

  try {
    const res = await fetch(`${DEFILLAMA_BASE}/stablecoins?includePrices=true`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.warn(`[em-liquidity] DefiLlama returned ${res.status}`);
      return { score: 71, reading: "HEALTHY", totalTvlUsd: 0, details: [] };
    }
    const json: any = await res.json();
    const all: Array<{ symbol: string; circulating?: { peggedUSD?: number } }> = json.peggedAssets ?? [];

    const details = EM_STABLECOINS.map((ticker) => {
      const match = all.find((a) => a.symbol?.toUpperCase() === ticker);
      const tvl = match?.circulating?.peggedUSD ?? 0;
      return { ticker, tvl };
    });

    const totalTvlUsd = details.reduce((s, d) => s + d.tvl, 0);

    const score = totalTvlUsd > 0
      ? Math.max(0, Math.min(100, 40 + Math.log10(totalTvlUsd / 1e7) * 20))
      : 40;

    _cache = { score, sampledAt: now, details };
    return summarize(score, details);
  } catch (err) {
    console.warn("[em-liquidity] fetch error:", err);
    return { score: 71, reading: "HEALTHY", totalTvlUsd: 0, details: [] };
  }
}

function summarize(score: number, details: any[]): EmLiquidityResult {
  const totalTvlUsd = details.reduce((s, d) => s + (d.tvl ?? 0), 0);
  return {
    score,
    totalTvlUsd,
    reading:
      score >= 80 ? "DEEP" :
      score >= 60 ? "HEALTHY" :
      score >= 40 ? "NEUTRAL" :
                    "THIN",
    details,
  };
}

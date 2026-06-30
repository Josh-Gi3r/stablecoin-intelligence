/**
 * DefiLlama Yields service. Pulls APY data for stablecoin pools across all
 * tracked DeFi protocols and returns the best APY per stablecoin symbol.
 *
 * Endpoint: https://yields.llama.fi/pools (free, unlimited, no key required).
 *
 * We return a map of ticker -> bestAPY so the Stablecoins page can render
 * a "Yield (APY)" column without an N+1 fan-out.
 */

import { cachedQuery } from "../cache";

const YIELDS_URL = "https://yields.llama.fi/pools";

type LlamaPool = {
  chain: string;
  project: string;
  symbol: string;
  tvlUsd: number;
  apy: number | null;
  apyBase?: number | null;
  apyReward?: number | null;
  stablecoin: boolean;
  ilRisk?: string;
  exposure?: string;
  underlyingTokens?: string[] | null;
};

export type YieldsByTicker = Record<string, {
  bestApy: number;
  medianApy: number;
  poolCount: number;
  topPool: { project: string; chain: string; tvlUsd: number } | null;
}>;

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 min, yields don't tick every second

/**
 * Returns a map of stablecoin ticker (upper-case) to its best APY across
 * all DefiLlama-tracked pools. Only includes pools tagged `stablecoin: true`
 * to avoid noise from highly-volatile pairs that happen to contain a stable.
 */
export async function getStablecoinYields(): Promise<YieldsByTicker> {
  return cachedQuery<YieldsByTicker>("defillama-yields", fetchAndIndex, {
    ttl: CACHE_TTL_MS,
    fallbackData: {},
  });
}

// Base stablecoin symbols that legitimately appear with a/c/s/y wrapper
// prefixes (aUSDC, cDAI, sDAI, yUSDC...). We only strip the prefix when the
// remainder is one of these — otherwise native tickers that merely START with
// A/C/S/Y (sUSD, AUSD, YUSD, AUDD, CUSD...) get corrupted into a different coin.
const WRAPPABLE_BASES = new Set([
  "USDC", "USDT", "DAI", "USDS", "USDE", "FRAX", "GHO", "LUSD", "USDP",
  "TUSD", "PYUSD", "USDD", "FDUSD", "USDL", "CRVUSD", "RLUSD", "USD1",
  "USDO", "DOLA", "MIM",
]);

async function fetchAndIndex(): Promise<YieldsByTicker> {
  const res = await fetch(YIELDS_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    console.warn(`[defillama-yields] returned ${res.status}`);
    return {};
  }
  const json = (await res.json()) as { data?: LlamaPool[] };
  const pools = json.data ?? [];

  const buckets: Record<string, LlamaPool[]> = {};
  for (const p of pools) {
    if (!p.stablecoin) continue;
    // Sanity: realistic stablecoin yields top out around 25-30%. Anything
    // above is almost certainly a leveraged/incentive-pumped pool that we
    // don't want to surface as "the yield" for a major coin.
    if (p.apy == null || p.apy <= 0 || p.apy > 30) continue;
    // TVL floor: ignore micro-pools that would otherwise dominate the
    // "best APY" calculation with unreachable rates.
    if (!p.tvlUsd || p.tvlUsd < 1_000_000) continue;
    // Single-symbol pools only; LP pairs are skipped.
    const sym = p.symbol?.toUpperCase();
    if (!sym || sym.includes("-") || sym.includes("/")) continue;
    // Strip a/c/s/y wrapper prefixes (aUSDC→USDC) ONLY when the remainder is a
    // known base ticker, so native A/C/S/Y coins (sUSD, AUDD…) aren't corrupted.
    const base = sym.replace(/^[ACSY]/, "");
    const cleaned = (WRAPPABLE_BASES.has(base) ? base : sym).replace(/^STETH$/, "stETH");
    if (cleaned.length < 3) continue;
    (buckets[cleaned] ??= []).push(p);
  }

  const out: YieldsByTicker = {};
  for (const [ticker, ps] of Object.entries(buckets)) {
    const sorted = [...ps].sort((a, b) => (b.apy ?? 0) - (a.apy ?? 0));
    const apys = sorted.map((p) => p.apy ?? 0);
    const top = sorted[0];
    out[ticker] = {
      bestApy: top.apy ?? 0,
      medianApy: median(apys),
      poolCount: ps.length,
      topPool: top
        ? { project: top.project, chain: top.chain, tvlUsd: top.tvlUsd ?? 0 }
        : null,
    };
  }
  return out;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

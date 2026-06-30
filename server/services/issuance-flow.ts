/**
 * Element #18 — Issuance / Redemption Flow.
 *
 * Net mint/burn per top stablecoin over 24h, derived from DefiLlama's
 * `circulating` vs `circulatingPrevDay` deltas. Methodology mirrors
 * shared/reference/stablecoinintel-loader.py:element_18_issuance_redemption.
 *
 *   mint  = max(0, circulating_now - circulating_prev_day)   per asset
 *   burn  = max(0, circulating_prev_day - circulating_now)   per asset
 *   net   = sum(mint) - sum(burn)                            over universe
 *
 * Universe restricted to fiat-backed assets so we don't mix in algorithmic
 * stablecoin supply churn that isn't really an issuance signal.
 *
 * For higher-fidelity real-time data wire Bitquery `Transfer` events where
 * sender = 0x0 (mint) or receiver = 0x0 (burn). The DefiLlama derivation is
 * good enough at daily resolution and costs zero in API quota.
 */

import { fetchDefillamaStablecoins, type DefillamaStablecoin } from "./defillama";

export type IssuanceMovement = {
  symbol: string;
  name: string;
  circulatingUsd: number;
  prevDayUsd: number;
  netFlow24hUsd: number;
  netFlow24hPct: number;
  direction: "mint" | "redeem" | "flat";
};

export type IssuanceFlow = {
  aggregateMintedUsd: number;
  aggregateRedeemedUsd: number;
  netUsd: number;
  topMovements: IssuanceMovement[];
  universeSize: number;
  updatedAt: string;
};

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 min — DefiLlama updates daily

let _cache: { data: IssuanceFlow; fetchedAt: number } | null = null;

export async function getIssuanceFlow(topN = 15): Promise<IssuanceFlow | null> {
  const now = Date.now();
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) {
    return _cache.data;
  }

  let assets: DefillamaStablecoin[];
  try {
    assets = await fetchDefillamaStablecoins();
  } catch (err) {
    console.warn("[issuance-flow] DefiLlama fetch failed:", err);
    return _cache?.data ?? null;
  }

  // Restrict to fiat-backed — algorithmic and crypto-collateralised supply
  // is influenced by collateral price moves, not net issuance/redemption.
  const fiat = assets.filter(
    (a) => (a.pegMechanism || "").toLowerCase() === "fiat-backed",
  );

  const movements: IssuanceMovement[] = [];
  for (const a of fiat) {
    const cur = Number(a.circulating?.peggedUSD ?? 0);
    const prev = Number(a.circulatingPrevDay?.peggedUSD ?? cur);
    if (!Number.isFinite(cur) || cur <= 0) continue;
    const delta = cur - prev;
    movements.push({
      symbol: a.symbol || "?",
      name: a.name || a.symbol || "Unknown",
      circulatingUsd: cur,
      prevDayUsd: prev,
      netFlow24hUsd: delta,
      netFlow24hPct: prev > 0 ? (delta / prev) * 100 : 0,
      direction: delta > 0 ? "mint" : delta < 0 ? "redeem" : "flat",
    });
  }

  movements.sort((a, b) => Math.abs(b.netFlow24hUsd) - Math.abs(a.netFlow24hUsd));

  const aggregateMintedUsd = movements
    .filter((m) => m.netFlow24hUsd > 0)
    .reduce((s, m) => s + m.netFlow24hUsd, 0);
  const aggregateRedeemedUsd = movements
    .filter((m) => m.netFlow24hUsd < 0)
    .reduce((s, m) => s + -m.netFlow24hUsd, 0);

  const data: IssuanceFlow = {
    aggregateMintedUsd,
    aggregateRedeemedUsd,
    netUsd: aggregateMintedUsd - aggregateRedeemedUsd,
    topMovements: movements.slice(0, topN),
    universeSize: fiat.length,
    updatedAt: new Date().toISOString(),
  };
  _cache = { data, fetchedAt: now };
  return data;
}

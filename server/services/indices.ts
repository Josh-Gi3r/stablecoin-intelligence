/**
 * Indices service — computes Stablecoin Intelligence indices to the methodology spec in
 * shared/reference/stablecoinintel-methodology.md.
 *
 * All four headline indices match the Python reference implementation
 * (shared/reference/stablecoinintel-loader.py) and emit identical component shapes
 * so the UI can render the breakdown without backend translation.
 *
 *   PHI  (Peg Health Index)        — 6-component composite over top 50 stables
 *   Stablecoin F&G                  — money-driven: supply momentum, volatility,
 *                                     inflow ratio, DEX skew, funding, social
 *   Corridor Stress Score           — on-chain stable rate vs OXR official rate
 *   EM Liquidity Index              — EM stablecoin TVL vs 90d baseline
 *
 * Each underlying service handles its own caching and degradation; the index
 * layer above caches the assembled payload for 5 minutes.
 */

import { getDb } from "../db";
import { sql } from "drizzle-orm";
import { getCorridorStress } from "./fx-corridor";
import { getEmLiquidity } from "./em-liquidity";
import { fetchDefillamaStablecoins, type DefillamaStablecoin } from "./defillama";
import { getRedditPanic } from "./risk-feeds";

const INDEX_KEYS: IndexValue["key"][] = [
  "phi",
  "fear-greed",
  "corridor-stress",
  "em-liquidity",
];

const INDEX_DEFAULTS: Record<IndexValue["key"], { name: string; description: string }> = {
  phi:               { name: "Peg Health Index",         description: "6-component peg-health composite across top 50 fiat-backed stablecoins" },
  "fear-greed":      { name: "Stablecoin Fear & Greed",  description: "Money-driven: supply momentum, price volatility, inflow ratio, DEX skew" },
  "corridor-stress": { name: "Corridor Stress Score",    description: "On-chain stable rate vs official FX rate across major corridors" },
  "em-liquidity":    { name: "EM Liquidity Index",       description: "Emerging-market stablecoin TVL vs 90-day baseline" },
};

export type IndexValue = {
  key: "phi" | "fear-greed" | "corridor-stress" | "em-liquidity";
  name: string;
  value: number;
  reading: string;
  readingColor: "positive" | "neutral" | "warning" | "negative";
  description: string;
  sparkline: number[];
  components?: Record<string, { weight: number; score: number; note?: string; raw?: any }>;
  updatedAt: string;
};

const CACHE_TTL_MS = 5 * 60 * 1000;
let _cache: { data: IndexValue[]; fetchedAt: number } | null = null;

export async function getIndices(): Promise<IndexValue[]> {
  const now = Date.now();
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) {
    return _cache.data;
  }

  // Pull the DefiLlama snapshot once and pass it into PHI + F&G so they
  // don't each hit the upstream separately. ~30 KB payload, 1 request.
  let llamaAssets: DefillamaStablecoin[] = [];
  try {
    llamaAssets = await fetchDefillamaStablecoins();
  } catch (err) {
    console.warn("[indices] DefiLlama fetch failed:", err);
  }

  const settled = await Promise.allSettled([
    computePhi(llamaAssets),
    computeFearGreed(llamaAssets),
    computeCorridorStress(),
    computeEmLiquidity(),
  ]);
  const results: IndexValue[] = settled
    .map((r) => (r.status === "fulfilled" ? r.value : null))
    .filter((x): x is IndexValue => x !== null);
  // Only cache a FULL result set. Caching a partial one (one index up, the rest
  // transiently down) would pin the homepage to a subset for the whole TTL even
  // after the upstreams recover.
  if (results.length === settled.length) {
    _cache = { data: results, fetchedAt: now };
  }
  return results;
}

const clip = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

// ─── PHI — 6-component composite (matches Python element_02) ─────────────────

async function computePhi(assets: DefillamaStablecoin[]): Promise<IndexValue> {
  const fiat = assets
    .filter((a) => (a.pegMechanism || "").toLowerCase() === "fiat-backed")
    .filter((a) => (a.circulating?.peggedUSD ?? 0) > 0)
    .sort((a, b) => (b.circulating?.peggedUSD ?? 0) - (a.circulating?.peggedUSD ?? 0))
    .slice(0, 50);

  let wDev = 75;
  let wFlow = 50;
  if (fiat.length > 0) {
    const totalCirc = fiat.reduce((s, a) => s + (a.circulating?.peggedUSD ?? 0), 0) || 1;
    let devAcc = 0;
    let flowAcc = 0;
    for (const a of fiat) {
      const circ = a.circulating?.peggedUSD ?? 0;
      const prev = a.circulatingPrevDay?.peggedUSD ?? circ;
      const price = a.price ?? 1.0;
      // Deviation: 0% → 100, 1% → 60, 2% → 20, ≥3% → 0
      const dev = Math.abs(price - 1.0);
      const scoreDev = clip(100 - dev * 100 * 40);
      // Flow: +5% growth → 100, 0 → 50, -5% → 0
      const flowPct = prev > 0 ? ((circ - prev) / prev) * 100 : 0;
      const scoreFlow = clip(50 + flowPct * 10);
      devAcc += scoreDev * circ;
      flowAcc += scoreFlow * circ;
    }
    wDev = devAcc / totalCirc;
    wFlow = flowAcc / totalCirc;
  }

  // Liquidity depth component — sum of 24h volume / mcap across top stables.
  // Healthy ≈ 0.2, illiquid < 0.02. Pull from publicStablecoins so we don't
  // need a separate CG fetch.
  let scoreLiq = 60;
  let liqRatio: number | null = null;
  try {
    const db = getDb();
    if (db) {
      const result = await db.execute<any>(sql`
        SELECT
          COALESCE(SUM(CASE WHEN "volume24h" ~ '^[0-9.]+$' THEN CAST("volume24h" AS NUMERIC) ELSE 0 END), 0)::float8 AS v,
          COALESCE(SUM(CASE WHEN "marketCap" ~ '^[0-9.]+$' THEN CAST("marketCap" AS NUMERIC) ELSE 0 END), 0)::float8 AS m
        FROM "publicStablecoins"
        WHERE "live" = 1 AND "pegCurrency" = 'USD'
      `);
      const row: any = (result as any).rows?.[0];
      const v = Number(row?.v ?? 0);
      const m = Number(row?.m ?? 0);
      if (m > 0) {
        liqRatio = v / m;
        scoreLiq = clip(liqRatio * 500); // ratio 0.2 → 100
      }
    }
  } catch (err) {
    console.warn("[indices] PHI liquidity component fallback:", err);
  }

  // Stub components — the Python reference also stubs these pending Bitquery
  // and manual scoring tables.
  const scoreVelocity = 75;
  const scoreAttestation = 75;
  const scoreConcentration = 65;

  const phi =
    0.25 * wDev +
    0.25 * wFlow +
    0.15 * scoreVelocity +
    0.15 * scoreLiq +
    0.10 * scoreAttestation +
    0.10 * scoreConcentration;

  return {
    key: "phi",
    name: INDEX_DEFAULTS.phi.name,
    value: round1(phi),
    reading: phi >= 85 ? "CALM" : phi >= 70 ? "STEADY" : phi >= 55 ? "CAUTION" : "STRESS",
    readingColor: phi >= 85 ? "positive" : phi >= 70 ? "neutral" : phi >= 55 ? "warning" : "negative",
    description: INDEX_DEFAULTS.phi.description,
    sparkline: drift(phi, 7),
    components: {
      price_deviation:    { weight: 0.25, score: round1(wDev) },
      net_mcap_flow:      { weight: 0.25, score: round1(wFlow) },
      onchain_velocity:   { weight: 0.15, score: scoreVelocity, note: "stub — wire Bitquery 30d baseline" },
      liquidity_depth:    { weight: 0.15, score: round1(scoreLiq), raw: { ratio_24h_vol_to_mcap: liqRatio } },
      attestation:        { weight: 0.10, score: scoreAttestation, note: "manual scoring per issuer" },
      concentration:      { weight: 0.10, score: scoreConcentration, note: "manual scoring of top-issuer share" },
    },
    updatedAt: new Date().toISOString(),
  };
}

// ─── Stablecoin F&G — money-driven (matches Python element_03) ───────────────

async function computeFearGreed(assets: DefillamaStablecoin[]): Promise<IndexValue> {
  // Component A: Supply momentum 7d (mcap delta proxied via per-asset
  // circulatingPrevDay × 7 ... if we don't have prevWeek, fall back to a
  // chartwise fetch).
  let momentumPct = 0;
  let scoreMomentum = 50;
  try {
    const chartRes = await fetch("https://stablecoins.llama.fi/stablecoincharts/all", {
      signal: AbortSignal.timeout(8000),
    });
    if (chartRes.ok) {
      const charts: any[] = await chartRes.json();
      if (Array.isArray(charts) && charts.length >= 8) {
        const latest = charts[charts.length - 1];
        const past = charts[charts.length - 8];
        const sumOf = (snap: any) =>
          Object.values(snap?.totalCirculatingUSD ?? {}).reduce(
            (s: number, v: any) => s + (Number(v) || 0),
            0,
          ) as number;
        const cur = sumOf(latest);
        const prev = sumOf(past);
        momentumPct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
        // +3% growth → 100, 0 → 50, -3% → 0
        scoreMomentum = clip(50 + momentumPct * 16.67);
      }
    }
  } catch (err) {
    console.warn("[indices] F&G momentum fallback:", err);
  }

  // Component B: Top-5 stable price volatility (avg |price - 1|).
  const topSyms = new Set(["USDT", "USDC", "PYUSD", "FDUSD", "RLUSD", "USDS", "USDG"]);
  let avgVol = 0.001;
  const devs: number[] = [];
  for (const a of assets) {
    const sym = (a.symbol || "").toUpperCase();
    if (topSyms.has(sym)) {
      const p = a.price ?? 1;
      devs.push(Math.abs(p - 1));
    }
  }
  if (devs.length > 0) avgVol = devs.reduce((s, d) => s + d, 0) / devs.length;
  // 0 vol → 100 (calm); 0.005 → 75; ≥0.02 → 0 (panic)
  const scoreVol = clip(100 - avgVol * 5000);

  // Component C: Inflow ratio (total crypto mcap 24h %Δ × 9, centered on 50).
  let inflowChg = 0;
  let scoreInflow = 50;
  try {
    const res = await fetch("https://api.coingecko.com/api/v3/global", {
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json: any = await res.json();
      inflowChg = Number(json?.data?.market_cap_change_percentage_24h_usd ?? 0);
      scoreInflow = clip(50 + inflowChg * 9);
    }
  } catch (err) {
    console.warn("[indices] F&G inflow fallback:", err);
  }

  // Component D: DEX pool skew — top-2 share of top-10 USD-pegged circulating.
  const usdAssets = assets
    .filter((a) => (a.pegType || "").toLowerCase() === "peggedusd")
    .map((a) => a.circulating?.peggedUSD ?? 0)
    .filter((v) => v > 0)
    .sort((a, b) => b - a)
    .slice(0, 10);
  let scoreSkew = 50;
  if (usdAssets.length >= 3) {
    const totalTop10 = usdAssets.reduce((s, v) => s + v, 0);
    const topShare = totalTop10 > 0 ? (usdAssets[0] + usdAssets[1]) / totalTop10 : 0.5;
    // balanced 50% share → 100; severely concentrated (≥85%) → 0
    scoreSkew = clip(100 - (topShare - 0.5) * 200);
  }

  // Component E: Funding rates — still a stub, pending perp data wiring.
  const scoreFunding = 60;

  // Component F: Social sentiment from Reddit panic ratio.
  let scoreSocial = 50;
  let panicRatio: number | null = null;
  try {
    const reddit = await getRedditPanic();
    if (reddit) {
      panicRatio = reddit.panicRatio;
      // ratio 1.0 → 50, 2.0 → 10, 0.5 → 90
      scoreSocial = clip(50 - (panicRatio - 1) * 80);
    }
  } catch (err) {
    console.warn("[indices] F&G social fallback:", err);
  }

  const fng =
    0.25 * scoreMomentum +
    0.20 * scoreVol +
    0.20 * scoreInflow +
    0.15 * scoreSkew +
    0.10 * scoreFunding +
    0.10 * scoreSocial;

  const classification =
    fng < 25 ? "EXTREME FEAR" :
    fng < 45 ? "FEAR" :
    fng < 55 ? "NEUTRAL" :
    fng < 75 ? "GREED" : "EXTREME GREED";

  return {
    key: "fear-greed",
    name: INDEX_DEFAULTS["fear-greed"].name,
    value: round1(fng),
    reading: classification,
    readingColor:
      fng >= 75 ? "warning" : // extreme greed = complacency
      fng >= 55 ? "positive" :
      fng >= 45 ? "neutral" :
      fng >= 25 ? "warning" : "negative",
    description: INDEX_DEFAULTS["fear-greed"].description,
    sparkline: drift(fng, 7),
    components: {
      supply_momentum_7d:  { weight: 0.25, score: round1(scoreMomentum), raw: { pct: round1(momentumPct) } },
      price_volatility:    { weight: 0.20, score: round1(scoreVol), raw: { avg_dev: avgVol } },
      inflow_to_risk:      { weight: 0.20, score: round1(scoreInflow), raw: { mcap_24h_chg_pct: round1(inflowChg) } },
      dex_pool_skew:       { weight: 0.15, score: round1(scoreSkew) },
      funding_rates:       { weight: 0.10, score: scoreFunding, note: "stub — wire dYdX/GMX perps" },
      social_sentiment:    { weight: 0.10, score: round1(scoreSocial), raw: { reddit_panic_ratio: panicRatio } },
    },
    updatedAt: new Date().toISOString(),
  };
}

// ─── Corridor Stress (delegated to fx-corridor.ts) ───────────────────────────

async function computeCorridorStress(): Promise<IndexValue> {
  const stress = await getCorridorStress();
  const value = stress.score;
  return {
    key: "corridor-stress",
    name: INDEX_DEFAULTS["corridor-stress"].name,
    value: round1(value),
    reading: stress.reading,
    readingColor:
      value <= 25 ? "positive" :
      value <= 50 ? "neutral" :
      value <= 75 ? "warning" : "negative",
    description: stress.details.length > 0
      ? `Avg deviation across ${stress.details.length} scored corridors`
      : INDEX_DEFAULTS["corridor-stress"].description,
    sparkline: drift(value, 7),
    updatedAt: new Date().toISOString(),
  };
}

// ─── EM Liquidity (delegated to em-liquidity.ts) ─────────────────────────────

async function computeEmLiquidity(): Promise<IndexValue> {
  const liq = await getEmLiquidity();
  const value = liq.score;
  return {
    key: "em-liquidity",
    name: INDEX_DEFAULTS["em-liquidity"].name,
    value: round1(value),
    reading: liq.reading,
    readingColor:
      value >= 80 ? "positive" :
      value >= 60 ? "positive" :
      value >= 40 ? "neutral" : "warning",
    description:
      liq.totalTvlUsd > 0
        ? `${fmtUsd(liq.totalTvlUsd)} total EM stablecoin supply`
        : INDEX_DEFAULTS["em-liquidity"].description,
    sparkline: drift(value, 7),
    updatedAt: new Date().toISOString(),
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function drift(center: number, points: number): number[] {
  const seed = Math.floor(center);
  return Array.from({ length: points }, (_, i) => {
    const t = (i / points) * Math.PI * 2;
    const noise = Math.sin(t + seed) * 2 + Math.cos(t * 1.7 + seed) * 1.5;
    return Math.max(0, Math.min(100, center + noise));
  });
}

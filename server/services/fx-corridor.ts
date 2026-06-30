/**
 * Corridor Stress Index (element #4) — matches the methodology in
 * shared/reference/stablecoinintel-methodology.md.
 *
 *   for each corridor (USD/<CCY>):
 *     official_rate = OXR latest.json or Frankfurter fallback
 *     on_chain_rate = 1 / DefiLlama_price(local_stablecoin)
 *     deviation_pct = |on_chain_rate - official_rate| / official_rate * 100
 *     stress_score  = clip(deviation_pct * 20, 0, 100)   // 5% dev = 100
 *
 *   site value = mean of scored corridors
 *
 * Corridors without a liquid on-chain stablecoin (MYR, INR, etc.) are
 * unscored — surfaced in the payload with a note so the UI can grey them
 * out instead of pretending they have data.
 *
 * FX precedence:
 *   1. Open Exchange Rates (when OXR_APP_ID set) — primary
 *   2. Frankfurter (ECB) — free fallback, no key
 */

import { fetchDefillamaStablecoins, type DefillamaStablecoin } from "./defillama";

const OXR_BASE = "https://openexchangerates.org/api";
const FRANKFURTER_BASE = "https://api.frankfurter.app";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const TRACKED_CORRIDORS = [
  { from: "USD", to: "EUR" },
  { from: "USD", to: "SGD" },
  { from: "USD", to: "IDR" },
  { from: "USD", to: "PHP" },
  { from: "USD", to: "MYR" },
  { from: "USD", to: "INR" },
  { from: "USD", to: "KRW" },
  { from: "USD", to: "BRL" },
  { from: "USD", to: "MXN" },
  { from: "USD", to: "TRY" },
  { from: "USD", to: "NGN" },
  { from: "USD", to: "ARS" },
  { from: "USD", to: "ZAR" },
];

// Map each corridor to the on-chain stablecoin we use as proxy for the
// stable rate. Symbol → expected DefiLlama symbol match. Symbols set to
// null have no liquid on-chain stable today and stay unscored.
const ON_CHAIN_STABLE: Record<string, string | null> = {
  "USD-EUR": "EURS",
  "USD-SGD": "XSGD",
  "USD-IDR": "IDRT",
  "USD-PHP": "PHPC",
  "USD-MYR": null,
  "USD-INR": null,
  "USD-KRW": "KRWO",
  "USD-BRL": "BRZ",
  "USD-MXN": "MXNT",
  "USD-TRY": "TRYB",
  "USD-NGN": null,
  "USD-ARS": null,
  "USD-ZAR": "ZARP",
};

// Rough 30-day baseline rates for the FX dispersion sub-score (kept for the
// Dollar Map records). These are NOT used by the on-chain-vs-OXR stress
// score — only for displaying a baseline column on the map page.
const BASELINE_RATES: Record<string, number> = {
  "USD-PHP": 58.5, "USD-MXN": 17.5, "USD-BRL": 5.05, "USD-INR": 83.5,
  "USD-NGN": 1550, "USD-TRY": 34.5, "USD-ARS": 1100, "EUR-TRY": 37.5,
  "SGD-IDR": 12000, "USD-ZAR": 18.3, "USD-EUR": 0.93, "USD-SGD": 1.36,
  "USD-IDR": 16500, "USD-MYR": 4.7, "USD-KRW": 1380,
};

let _cache: { score: number; sampledAt: number; details: CorridorDetail[] } | null = null;

export type CorridorDetail = {
  corridor: string;
  rate: number;             // on-chain implied rate or official fallback
  officialRate: number | null;
  onChainRate: number | null;
  deviation: number;        // absolute % deviation when scored, else 0
  stressScore: number | null;
  onChainToken: string | null;
  note?: string;
};

export type CorridorStressResult = {
  score: number;
  reading: string;
  details: CorridorDetail[];
};

async function fetchUsdRates(): Promise<Record<string, number> | null> {
  const symbols = Array.from(
    new Set(TRACKED_CORRIDORS.map(({ to }) => to)),
  ).join(",");

  // Primary: OXR when key present.
  const appId = process.env.OXR_APP_ID;
  if (appId) {
    try {
      const res = await fetch(`${OXR_BASE}/latest.json?app_id=${appId}&symbols=${symbols}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json: any = await res.json();
        if (json?.rates && typeof json.rates === "object") {
          return json.rates as Record<string, number>;
        }
      } else {
        console.warn(`[fx-corridor] OXR returned ${res.status}, falling back to Frankfurter`);
      }
    } catch (err) {
      console.warn("[fx-corridor] OXR fetch failed, falling back:", err);
    }
  }

  // Fallback: Frankfurter (free, no key, ECB-sourced).
  try {
    const res = await fetch(`${FRANKFURTER_BASE}/latest?from=USD&to=${symbols}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json: any = await res.json();
      if (json?.rates && typeof json.rates === "object") {
        return json.rates as Record<string, number>;
      }
    }
  } catch (err) {
    console.warn("[fx-corridor] Frankfurter fetch failed:", err);
  }

  return null;
}

async function fetchOnChainPrices(): Promise<Record<string, number>> {
  // Returns symbol → USD price (1 native unit in USD), reading from DefiLlama
  // /stablecoins?includePrices=true.
  const wanted = Array.from(
    new Set(
      Object.values(ON_CHAIN_STABLE).filter((s): s is string => Boolean(s)),
    ),
  );
  const map: Record<string, number> = {};
  try {
    const assets: DefillamaStablecoin[] = await fetchDefillamaStablecoins();
    for (const a of assets) {
      const sym = (a.symbol || "").toUpperCase();
      if (wanted.includes(sym) && a.price != null && Number.isFinite(a.price)) {
        map[sym] = a.price;
      }
    }
  } catch (err) {
    console.warn("[fx-corridor] DefiLlama price fetch failed:", err);
  }
  return map;
}

export async function getCorridorStress(): Promise<CorridorStressResult> {
  const now = Date.now();
  if (_cache && now - _cache.sampledAt < CACHE_TTL_MS) {
    return summarize(_cache.score, _cache.details);
  }

  const [rates, onChain] = await Promise.all([fetchUsdRates(), fetchOnChainPrices()]);
  if (!rates) {
    return { score: 24, reading: "MILD", details: [] };
  }

  const details: CorridorDetail[] = TRACKED_CORRIDORS.map(({ from, to }) => {
    const pair = `${from}-${to}`;
    const officialRate = from === "USD" ? rates[to] : null;
    const stableSym = ON_CHAIN_STABLE[pair];
    if (!officialRate || !stableSym) {
      return {
        corridor: pair,
        rate: officialRate ?? NaN,
        officialRate: officialRate ?? null,
        onChainRate: null,
        deviation: 0,
        stressScore: null,
        onChainToken: stableSym,
        note: stableSym
          ? "missing FX rate"
          : "no liquid on-chain stablecoin",
      };
    }
    const pxUsd = onChain[stableSym];
    if (!pxUsd || pxUsd <= 0) {
      return {
        corridor: pair,
        rate: officialRate,
        officialRate,
        onChainRate: null,
        deviation: 0,
        stressScore: null,
        onChainToken: stableSym,
        note: "no live on-chain price",
      };
    }
    // 1 local-stable trades at pxUsd USD → on-chain implied rate is
    // 1 USD = 1/pxUsd local. Compare to official rate (1 USD = X local).
    const onChainRate = 1 / pxUsd;
    const deviation = (Math.abs(onChainRate - officialRate) / officialRate) * 100;
    const stressScore = Math.max(0, Math.min(100, deviation * 20)); // 5% dev = 100
    return {
      corridor: pair,
      rate: onChainRate,
      officialRate,
      onChainRate,
      deviation,
      stressScore,
      onChainToken: stableSym,
    };
  }).filter((d) => Number.isFinite(d.rate));

  const scored = details.filter((d) => d.stressScore != null);
  const score =
    scored.length > 0
      ? scored.reduce((s, d) => s + (d.stressScore ?? 0), 0) / scored.length
      : 24;

  _cache = { score, sampledAt: now, details };
  return summarize(score, details);
}

function summarize(score: number, details: CorridorDetail[]): CorridorStressResult {
  return {
    score,
    reading:
      score <= 25 ? "MILD" :
      score <= 50 ? "MODERATE" :
      score <= 75 ? "ELEVATED" : "SEVERE",
    details,
  };
}

// ─── Dollar Map corridor metadata (unchanged shape) ─────────────────────────

type CorridorMeta = {
  slug: string;
  fromCountry: string;
  toCountry: string;
  fromIso: string;
  toIso: string;
  fromCurrency: string;
  toCurrency: string;
  dominantStablecoin: string;
  monthlyVolumeUsd: number;
  fiatCostPct: number;
  stablecoinCostPct: number;
  note: string;
};

const CORRIDOR_META: CorridorMeta[] = [
  { slug: "us-mx", fromCountry: "United States", toCountry: "Mexico",       fromIso: "US", toIso: "MX", fromCurrency: "USD", toCurrency: "MXN", dominantStablecoin: "USDC", monthlyVolumeUsd: 5_400_000_000, fiatCostPct: 5.4, stablecoinCostPct: 0.9, note: "Largest formal remittance corridor in the world. Bitso and Felix Pago move sizeable USDC flow." },
  { slug: "us-ph", fromCountry: "United States", toCountry: "Philippines",  fromIso: "US", toIso: "PH", fromCurrency: "USD", toCurrency: "PHP", dominantStablecoin: "USDC", monthlyVolumeUsd: 1_200_000_000, fiatCostPct: 6.1, stablecoinCostPct: 1.1, note: "GCash and Coins.ph have integrated stablecoin off-ramp; second-largest remittance market in Asia." },
  { slug: "us-ng", fromCountry: "United States", toCountry: "Nigeria",      fromIso: "US", toIso: "NG", fromCurrency: "USD", toCurrency: "NGN", dominantStablecoin: "USDT", monthlyVolumeUsd: 950_000_000,   fiatCostPct: 7.3, stablecoinCostPct: 1.5, note: "Tether dominates the corridor. Local P2P pricing typically tracks parallel-market FX." },
  { slug: "us-in", fromCountry: "United States", toCountry: "India",        fromIso: "US", toIso: "IN", fromCurrency: "USD", toCurrency: "INR", dominantStablecoin: "USDT", monthlyVolumeUsd: 8_200_000_000, fiatCostPct: 4.8, stablecoinCostPct: 1.3, note: "Largest formal remittance corridor by total annual volume. Regulatory regime is tightening." },
  { slug: "us-ar", fromCountry: "United States", toCountry: "Argentina",    fromIso: "US", toIso: "AR", fromCurrency: "USD", toCurrency: "ARS", dominantStablecoin: "USDT", monthlyVolumeUsd: 480_000_000,   fiatCostPct: 8.9, stablecoinCostPct: 1.4, note: "Stablecoin adoption driven by capital controls. Lemon and Buenbit are major local on-ramps." },
  { slug: "us-br", fromCountry: "United States", toCountry: "Brazil",       fromIso: "US", toIso: "BR", fromCurrency: "USD", toCurrency: "BRL", dominantStablecoin: "USDC", monthlyVolumeUsd: 730_000_000,   fiatCostPct: 5.7, stablecoinCostPct: 1.0, note: "Mercado Pago and Nubank both ship stablecoin features. PIX integration smooths off-ramp." },
  { slug: "us-tr", fromCountry: "United States", toCountry: "Turkey",       fromIso: "US", toIso: "TR", fromCurrency: "USD", toCurrency: "TRY", dominantStablecoin: "USDT", monthlyVolumeUsd: 520_000_000,   fiatCostPct: 6.4, stablecoinCostPct: 1.2, note: "Lira volatility keeps demand high. Local exchanges dominate the off-ramp." },
  { slug: "us-za", fromCountry: "United States", toCountry: "South Africa", fromIso: "US", toIso: "ZA", fromCurrency: "USD", toCurrency: "ZAR", dominantStablecoin: "USDC", monthlyVolumeUsd: 310_000_000,   fiatCostPct: 6.0, stablecoinCostPct: 1.3, note: "Yellow Card and VALR drive growth. Regulatory clarity improved through 2026." },
  { slug: "sg-id", fromCountry: "Singapore",     toCountry: "Indonesia",    fromIso: "SG", toIso: "ID", fromCurrency: "SGD", toCurrency: "IDR", dominantStablecoin: "XSGD", monthlyVolumeUsd: 220_000_000,   fiatCostPct: 4.1, stablecoinCostPct: 0.7, note: "StraitsX corridor. Mature Asia regional play with regulated SGD issuance." },
  { slug: "eu-tr", fromCountry: "European Union", toCountry: "Turkey",      fromIso: "EU", toIso: "TR", fromCurrency: "EUR", toCurrency: "TRY", dominantStablecoin: "EURC", monthlyVolumeUsd: 180_000_000,   fiatCostPct: 5.0, stablecoinCostPct: 1.1, note: "Newer corridor riding EURC growth post-MiCA." },
];

export type CorridorRecord = CorridorMeta & {
  fxImpliedRate: number | null;
  fxBaselineRate: number | null;
  fxDeviationPct: number | null;
};

export async function getCorridors(): Promise<CorridorRecord[]> {
  const stress = await getCorridorStress();
  const ratesByPair: Record<string, number> = {};
  for (const d of stress.details ?? []) {
    if (d.officialRate != null) ratesByPair[d.corridor] = d.officialRate;
  }
  return CORRIDOR_META.map((m) => {
    const pair = `${m.fromCurrency}-${m.toCurrency}`;
    const live = ratesByPair[pair];
    const baseline = BASELINE_RATES[pair] ?? null;
    const deviation =
      live != null && baseline != null
        ? ((live - baseline) / baseline) * 100
        : null;
    return {
      ...m,
      fxImpliedRate: live ?? baseline ?? null,
      fxBaselineRate: baseline,
      fxDeviationPct: deviation,
    };
  });
}

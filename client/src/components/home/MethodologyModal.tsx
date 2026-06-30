import { useEffect } from "react";
import { X } from "lucide-react";

type ReadingBand = {
  range: string;
  label: string;
  meaning: string;
};

type Entry = {
  name: string;
  signal: string;
  formula: string;
  readings: ReadingBand[];
  cadence: string;
};

const ENTRIES: Entry[] = [
  {
    name: "Peg Health Index",
    signal:
      "How tightly the top USD-pegged stablecoins are holding $1.00. 100 = every coin trading at exactly $1.0000 right now. The score drops as peg deviation widens.",
    formula:
      "100 − (weighted average of |currentPrice − 1.0| × 10,000 bps) across USD-pegged stablecoins above $10M mcap, capped at 0.",
    readings: [
      {
        range: "95 – 100",
        label: "Tight",
        meaning:
          "All majors sitting within ~5 bps of $1.00. Healthy on/off-ramp liquidity, no banking stress in the system. Normal operating state.",
      },
      {
        range: "85 – 95",
        label: "Calm with drift",
        meaning:
          "10–20 bps spread on some coins. Background noise — minor demand imbalances, weekend liquidity thinness, or a single coin trading off ahead of an attestation. No real risk signal.",
      },
      {
        range: "70 – 85",
        label: "Stress emerging",
        meaning:
          "One or two majors trading 30–100 bps off $1. Usually means a banking event, redemption queue, or issuer scrutiny is unfolding. Worth watching.",
      },
      {
        range: "50 – 70",
        label: "Material depeg",
        meaning:
          "A major coin trading >1% off peg. Comparable to USDT during the May 2022 LUNA contagion or LUSD in March 2023. Real money at risk.",
      },
      {
        range: "0 – 50",
        label: "Crisis",
        meaning:
          "USDC-SVB territory (USDC hit 87 cents in March 2023) or worse. Multiple coins broken, redemption channels frozen. Capital flight in progress.",
      },
    ],
    cadence: "Recomputed every 5 minutes from live prices.",
  },
  {
    name: "Stablecoin Trust & Fear",
    signal:
      "Sentiment read from stablecoin-related headlines. Like Bitcoin's Fear & Greed index — extremes are the signal, not the middle. The reading is a 7-day rolling balance of positive (launches, partnerships, adoption, regulatory wins) versus negative (depegs, hacks, lawsuits, exchange failures) coverage.",
    formula:
      "Average headline sentiment over the trailing 7 days mapped to a [0, 100] scale centred at 50. Bullish and bearish keyword lexicons score each headline.",
    readings: [
      {
        range: "0 – 25",
        label: "Extreme Fear (capitulation)",
        meaning:
          "Headlines dominated by hacks, depegs, lawsuits, exchange collapses, regulatory crackdowns. Historically a contrarian buy signal — extreme fear marks local bottoms because the bad news is already priced in.",
      },
      {
        range: "25 – 45",
        label: "Cautious",
        meaning:
          "Mixed-to-negative coverage. Regulatory scrutiny, minor depegs, declining yields, redemption pressure on a smaller issuer. Risk-off but not panic.",
      },
      {
        range: "45 – 55",
        label: "Neutral",
        meaning:
          "Balanced flow. Launches and headwinds roughly cancel. Market is in wait-and-see mode.",
      },
      {
        range: "55 – 75",
        label: "Trust",
        meaning:
          "Tilt toward partnerships, growth metrics, on-chain volume records, supportive regulation. Healthy expansion phase.",
      },
      {
        range: "75 – 100",
        label: "Extreme Trust (euphoria)",
        meaning:
          "Wall-to-wall optimism — BlackRock-style endorsements, GENIUS-Act-class policy wins, mass adoption headlines. Historically a contrarian sell signal — the market is ignoring risk and priced for perfection.",
      },
    ],
    cadence: "Refreshed every 30 minutes from the rolling 7-day headline window.",
  },
  {
    name: "Corridor Stress Score",
    signal:
      "How disorderly the world's major remittance corridors look right now. Measures the gap between mid-market FX rates and stablecoin-implied rates across ten major corridors. Higher means wider dispersion.",
    formula:
      "Average absolute percentage deviation between mid-market FX and the stablecoin-implied rate across ten major remittance corridors (US-MX, US-PH, US-IN, US-VN, EU-NG, AE-PH, SG-ID, AU-PH, US-AR, US-TR).",
    readings: [
      {
        range: "0 – 15",
        label: "Calm",
        meaning:
          "Stablecoin rates within ~25 bps of mid-market across every tracked corridor. Healthy FX arbitrage, deep on/off-ramp liquidity.",
      },
      {
        range: "15 – 35",
        label: "Normal friction",
        meaning:
          "Typical day-to-day spread (25–75 bps) on EM corridors. Reflects weekend liquidity gaps, local payment-system downtime, or routine on-ramp fees.",
      },
      {
        range: "35 – 55",
        label: "Elevated",
        meaning:
          "Multiple corridors trading 1%+ wide. Argentina-, Turkey-, or Nigeria-class local FX pressure. Capital controls tightening or off-ramp scarcity in specific corridors.",
      },
      {
        range: "55 – 75",
        label: "High",
        meaning:
          "Several corridors 2%+ wide. Stablecoins becoming a true parallel FX rail — a sign the official market is restricted, banks are turning away USD demand, or sanctions are biting.",
      },
      {
        range: "75 – 100",
        label: "Severe disorder",
        meaning:
          "Currency-crisis territory. Multiple corridors trading 5%+ wide. Stablecoins functioning as the primary cross-border channel because the conventional system has broken down locally.",
      },
    ],
    cadence: "Recomputed every 5 minutes from live FX and stablecoin spot prices.",
  },
  {
    name: "EM Liquidity Index",
    signal:
      "How much on-chain depth sits in non-USD-major stablecoin pairs. Tracks TVL in EM stablecoin pools — peso, real, naira, rand, peso, IDR, PHP, INR, VND, TRY. Higher means more depth outside the US dollar.",
    formula:
      "Aggregate TVL across emerging-market stablecoin pools, scaled to [0, 100] against the trailing 90-day max.",
    readings: [
      {
        range: "0 – 15",
        label: "Drained",
        meaning:
          "Sub-$5M aggregate EM stablecoin TVL. Local users priced out of on-chain swaps. Usually follows a major depeg, sanctions event, or local regulator action against stablecoin venues.",
      },
      {
        range: "15 – 35",
        label: "Thin",
        meaning:
          "TVL in the $5–25M range. Functional for retail-sized swaps but $100K+ trades hit visible slippage. Capital flight risk if it falls further.",
      },
      {
        range: "35 – 60",
        label: "Functional",
        meaning:
          "Typical operating range for the current EM stablecoin ecosystem. $1M trades execute with modest impact. Mature on/off-ramps active in 4–5 corridors.",
      },
      {
        range: "60 – 85",
        label: "Healthy",
        meaning:
          "TVL above 90-day trend. Real local depth — institutions and corporates routing FX flow on-chain. PSP integrations expanding.",
      },
      {
        range: "85 – 100",
        label: "Deep",
        meaning:
          "Record territory. EM stablecoin rails matching or exceeding the depth of traditional local FX markets. Often coincides with peak local-currency volatility.",
      },
    ],
    cadence: "Refreshed every 5 minutes from on-chain pool data.",
  },
];

export function MethodologyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-8 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Stablecoin Intelligence Indices methodology"
    >
      <div
        className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-white border-2 border-black shadow-[12px_12px_0_0_rgba(0,217,106,1)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-black px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase text-[#00D26A] mb-0.5">Methodology</div>
            <h3 className="text-xl font-bold">Stablecoin Intelligence Indices</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-500 hover:text-black transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <p className="text-sm text-gray-700 leading-relaxed">
            Four live readings of the stablecoin economy. Each index has a defined scale and a clear interpretation for every band — like the Bitcoin Fear &amp; Greed index, but built for stablecoins. No mock data.
          </p>
          {ENTRIES.map((e) => (
            <div key={e.name} className="border border-black p-4">
              <h4 className="text-base font-bold mb-2">{e.name}</h4>
              <dl className="text-sm space-y-3">
                <div>
                  <dt className="text-[10px] font-bold tracking-widest uppercase text-gray-500">Signal</dt>
                  <dd className="mt-0.5">{e.signal}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-widest uppercase text-gray-500">Formula</dt>
                  <dd className="mt-0.5 font-mono text-xs leading-relaxed">{e.formula}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1.5">Reading bands</dt>
                  <dd className="mt-0.5">
                    <ul className="space-y-2">
                      {e.readings.map((r) => (
                        <li key={r.range} className="flex gap-3 leading-relaxed">
                          <span className="flex-shrink-0 inline-flex items-baseline gap-1.5 font-mono text-[11px]">
                            <span className="font-bold text-black tabular-nums">{r.range}</span>
                          </span>
                          <span className="flex-1">
                            <span className="font-bold">{r.label}.</span>{" "}
                            <span className="text-gray-700">{r.meaning}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-widest uppercase text-gray-500">Cadence</dt>
                  <dd className="mt-0.5">{e.cadence}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { ArrowRight, Info, X } from "lucide-react";
import { MethodologyModal } from "./MethodologyModal";
import { GaugeDial, type GaugeDialColor } from "../stablecoin/GaugeDial";

const INDEX_TOOLTIPS: Record<string, string> = {
  phi:
    "Peg Health Index. 100 = every top USD stablecoin sitting at exactly $1.0000. 90+ is calm. 70–90 shows real drift (rate stress, low liquidity). Under 70 means a major is depegging — USDC hit 87 during the SVB crisis.",
  "fear-greed":
    "Stablecoin Trust & Fear. 0 = capitulation: headlines dominated by hacks, depegs, lawsuits, exchange failures. 100 = euphoria: wall-to-wall launches, partnerships, regulatory wins. Both extremes warn of a turn — extreme fear has historically marked local bottoms, extreme trust marks the top.",
  "corridor-stress":
    "Corridor Stress. 0 = stablecoin rates match mid-market FX across major remittance corridors. 50 = several corridors showing 1%+ dispersion (Argentina, Turkey, Nigeria-class pressure). 100 = severe disorder — capital controls, currency collapse, parallel-system territory.",
  "em-liquidity":
    "EM Liquidity. 0 = no depth in non-USD stablecoin pools, EM users priced out of on-chain swaps. 50 = functional but slippage hits on $1M+ trades. 100 = record TVL, mature local on/off-ramp infrastructure.",
};

const READING_COLORS = {
  positive: "text-[#00D26A]",
  neutral:  "text-gray-700",
  warning:  "text-orange-600",
  negative: "text-red-600",
} as const;

// (Local IndexGauge widget removed — replaced by the shared GaugeDial that
// the Stablecoins page also uses, so PEG HEALTH / FEAR & GREED / CORRIDOR
// STRESS / EM LIQUIDITY look identical on both surfaces. See
// client/src/components/stablecoin/GaugeDial.tsx.)

export function IndicesStrip() {
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const { data: indices } = trpc.indices.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  // Lock body scroll while the mobile info sheet is open.
  useEffect(() => {
    if (!infoKey) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [infoKey]);

  // Close info sheet on Escape.
  useEffect(() => {
    if (!infoKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInfoKey(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [infoKey]);

  const activeIdx = infoKey && Array.isArray(indices)
    ? (indices as any[]).find((i) => i?.key === infoKey)
    : null;

  return (
    <section className="py-12 border-t border-black">
      <div
        style={{
          maxWidth: "var(--page-max-width)",
          marginLeft: "auto",
          marginRight: "auto",
          paddingLeft: "var(--page-gutter-mobile)",
          paddingRight: "var(--page-gutter-mobile)",
        }}
      >
        <div className="flex items-end justify-between mb-6 gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#00D26A]" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Stablecoin Intelligence Indices</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Live <span className="text-[#00D26A]">readings</span>
            </h2>
          </div>
          {/* Methodology button, visible on every viewport. Mobile gets a compact icon + label. */}
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="flex-shrink-0 inline-flex items-center gap-1 text-xs sm:text-sm font-bold uppercase tracking-wide hover:text-[#00D26A] transition border border-black sm:border-0 px-2 py-1 sm:px-0 sm:py-0"
          >
            <Info className="w-3.5 h-3.5 sm:hidden" />
            <span>Methodology</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
          {(indices ?? Array.from({ length: 4 })).map((idx: any, i: number) => {
            // Loading placeholder
            if (!idx) {
              return (
                <div key={i} className="bg-white border border-black p-3 sm:p-5 animate-pulse">
                  <div className="h-3 bg-gray-200 w-2/3 mb-3" />
                  <div className="h-8 sm:h-10 bg-gray-200 mb-2" />
                  <div className="h-2 bg-gray-200 w-1/3 mb-3" />
                  <div className="h-16 sm:h-20 bg-gray-100" />
                </div>
              );
            }

            // Soft fallback for missing or zero values: keep the tile but
            // show a "Refreshing" placeholder so the strip doesn't have an
            // alarming "Source down" message while the upstream loads.
            if (idx.value === 0 || idx.value == null) {
              return (
                <div key={idx.key ?? i} className="bg-white border border-black p-3 sm:p-5">
                  <div className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-3">
                    {idx.name}
                  </div>
                  <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold mb-1 leading-none text-gray-400">
                    Refreshing
                  </div>
                  <div className="text-xs font-bold tracking-wider uppercase mb-3 text-gray-400">
                    Updating data
                  </div>
                  <div className="h-16 sm:h-20" />
                  <p className="hidden sm:block text-[10px] text-gray-500 mt-2 leading-tight">{idx.description}</p>
                </div>
              );
            }

            const color = (idx.readingColor as keyof typeof READING_COLORS) ?? "neutral";
            const tooltip = INDEX_TOOLTIPS[idx.key] ?? idx.description;
            return (
              <button
                key={idx.key}
                type="button"
                onClick={() => setInfoKey(idx.key)}
                className="relative text-left bg-white border border-black p-3 sm:p-5 sm:hover:translate-x-[-4px] sm:hover:translate-y-[-4px] sm:hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] transition-transform group"
                aria-label={`Open ${idx.name} explanation`}
              >
                <span className="absolute top-2 right-2 text-gray-400 group-hover:text-gray-700 transition-colors">
                  <Info className="w-3.5 h-3.5" />
                </span>
                <GaugeDial
                  value={idx.value}
                  label={idx.name}
                  reading={(idx.reading ?? "").toUpperCase()}
                  color={color as GaugeDialColor}
                />
                <p className="hidden sm:block text-[10px] text-gray-500 mt-2 leading-tight text-center">{idx.description}</p>

                {/* Desktop-only hover tooltip with the longer explanation. Mobile
                    users get the same content via the tap-opened info sheet below. */}
                <div
                  className="hidden sm:block absolute left-0 right-0 -bottom-2 translate-y-full bg-black text-white text-[11px] leading-snug p-3 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-30 shadow-lg"
                  role="tooltip"
                >
                  {tooltip}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <MethodologyModal open={methodologyOpen} onClose={() => setMethodologyOpen(false)} />

      {/* Per-card info sheet. Opens on any viewport when an index card is
          tapped, gives mobile users access to the same explanation desktop
          users see on hover. */}
      {activeIdx && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-6"
          onClick={() => setInfoKey(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full sm:max-w-md bg-white border-t-2 sm:border-2 border-black shadow-[0_-12px_0_0_rgba(0,217,106,1)] sm:shadow-[12px_12px_0_0_rgba(0,217,106,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-black flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold tracking-widest uppercase text-[#00D26A] mb-0.5">
                  What this means
                </div>
                <h3 className="text-lg font-bold leading-tight">{activeIdx.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInfoKey(null)}
                className="text-gray-500 hover:text-black transition p-1"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4">
              <div className="font-mono tabular-nums text-3xl font-bold leading-none mb-1">
                {activeIdx.value.toFixed(activeIdx.value >= 100 ? 0 : 1)}
              </div>
              <div className={`text-xs font-bold tracking-wider uppercase mb-4 ${READING_COLORS[(activeIdx.readingColor as keyof typeof READING_COLORS) ?? "neutral"]}`}>
                {activeIdx.reading}
              </div>
              <p className="text-sm leading-relaxed text-gray-800">
                {INDEX_TOOLTIPS[activeIdx.key] ?? activeIdx.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  setInfoKey(null);
                  setMethodologyOpen(true);
                }}
                className="mt-5 w-full inline-flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-widest text-gray-700 hover:text-[#00D26A] transition border border-black px-3 py-2"
              >
                Full methodology <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

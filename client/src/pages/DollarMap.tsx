import { useEffect, useMemo, useState } from "react";
import { Globe, Info, X, ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import { trpc } from "@/lib/trpc";
import { updateSEO } from "@/lib/seo";

type Corridor = {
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
  fxImpliedRate: number | null;
  fxBaselineRate: number | null;
  fxDeviationPct: number | null;
};

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return `$${n.toLocaleString()}`;
}

function fmtRate(n: number | null, to: string): string {
  if (n == null) return "—";
  if (n >= 100) return `${n.toFixed(0)} ${to}`;
  if (n >= 10) return `${n.toFixed(2)} ${to}`;
  return `${n.toFixed(4)} ${to}`;
}

function MethodologyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-8 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto bg-white border-2 border-black shadow-[12px_12px_0_0_rgba(0,217,106,1)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-black px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase text-[#00D26A] mb-0.5">Methodology</div>
            <h3 className="text-xl font-bold">Dollar Map</h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-500 hover:text-black transition" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 text-sm leading-relaxed space-y-4">
          <p>
            The Dollar Map tracks ten of the largest stablecoin remittance corridors in the world. Each corridor card surfaces the dominant stablecoin used, an estimated monthly volume, the typical fiat-rails cost, and the equivalent stablecoin-rails cost.
          </p>
          <p>
            <strong>FX implied rate</strong> reads live mid-market quotes when available. Otherwise the card displays the recent baseline rate the corridor was last benchmarked against.
          </p>
          <p>
            <strong>Volume estimates</strong> are compiled from issuer disclosures, on-chain stablecoin TVL splits, and standard remittance-corridor benchmarks. They're meant to be illustrative for v1, not a real-time payments feed.
          </p>
          <p>
            <strong>Fiat versus stablecoin cost</strong> blends typical retail remittance fees with mid-corridor FX spread. Stablecoin cost reflects the average integrated on-ramp plus off-ramp spread, not theoretical settlement cost.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function DollarMap() {
  const { data: corridors, isLoading } = trpc.corridors.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });
  const [active, setActive] = useState<Corridor | null>(null);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  useEffect(() => {
    updateSEO({
      title: "Dollar Map, Where Stablecoins Move | Stablecoin Intelligence",
      description: "Live view of the largest stablecoin remittance corridors. Volume, fees, and FX dispersion for US/MX, US/PH, US/NG, US/IN, and more.",
      keywords: "stablecoin remittance corridors, USDC remittance, USDT remittance, stablecoin map, dollar map",
      url: "https://example.com/dollar-map",
      type: "website",
    });
  }, []);

  const sorted = useMemo(
    () => (corridors ?? []).slice().sort((a: any, b: any) => b.monthlyVolumeUsd - a.monthlyVolumeUsd),
    [corridors]
  );
  const totalMonthly = useMemo(
    () => sorted.reduce((s: number, c: any) => s + (c.monthlyVolumeUsd ?? 0), 0),
    [sorted]
  );

  return (
    <div className="min-h-screen bg-white">
      <Header />

      <section className="border-b border-black/10 bg-white">
        <div className="container pt-[53px] sm:pt-[53px] pb-8">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="h-6 w-6 text-[#00D26A]" />
            <span className="text-xs font-bold text-[#00D26A] tracking-widest uppercase">Dollar Map</span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-[0.95] tracking-tight mb-4">
            <span className="text-gray-900">WHERE</span><br />
            <span className="text-[#00D26A]">DOLLARS MOVE.</span>
          </h1>
          <p className="mt-2 text-sm sm:text-base text-gray-700 max-w-2xl leading-relaxed">
            Ten of the largest stablecoin remittance corridors on the planet. Dominant stablecoin, monthly volume, fiat versus stablecoin cost, and live FX dispersion.
          </p>
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-700 hover:text-[#00D26A] transition"
          >
            <Info className="w-3.5 h-3.5" /> Methodology
          </button>
        </div>
      </section>

      <section className="container py-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
          <div className="border border-black bg-white p-4">
            <div className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Corridors tracked</div>
            <div className="font-mono tabular-nums text-3xl font-bold">{sorted.length || "—"}</div>
          </div>
          <div className="border border-black bg-white p-4">
            <div className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Monthly volume, est.</div>
            <div className="font-mono tabular-nums text-3xl font-bold">{totalMonthly ? fmtUsd(totalMonthly) : "—"}</div>
          </div>
          <div className="border border-black bg-white p-4">
            <div className="text-[10px] font-bold tracking-widest uppercase text-gray-500 mb-1">Average savings</div>
            <div className="font-mono tabular-nums text-3xl font-bold">
              {sorted.length
                ? `${(
                    sorted.reduce((s: number, c: Corridor) => s + (c.fiatCostPct - c.stablecoinCostPct), 0) /
                    sorted.length
                  ).toFixed(1)} pts`
                : "—"}
            </div>
            <div className="text-[10px] text-gray-500 mt-1">Fiat vs stablecoin cost spread, on average</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-6">
          <div className="space-y-3">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="border border-black bg-white p-5 animate-pulse h-32" />
                ))
              : sorted.map((c: Corridor) => {
                  const savings = (c.fiatCostPct - c.stablecoinCostPct).toFixed(1);
                  const selected = active?.slug === c.slug;
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => setActive(c)}
                      className={`w-full text-left border bg-white p-5 transition-shadow sm:hover:translate-x-[-3px] sm:hover:translate-y-[-3px] sm:hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] ${
                        selected ? "border-[#00D26A] shadow-[6px_6px_0_0_rgba(0,210,106,1)]" : "border-black"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-4 mb-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold tracking-tight">
                            {c.fromCountry} → {c.toCountry}
                          </span>
                          <span className="text-[10px] font-mono uppercase tracking-widest text-gray-500">
                            {c.fromIso}/{c.toIso}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase bg-black text-white">
                          {c.dominantStablecoin}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 leading-snug mb-3 line-clamp-2">{c.note}</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                        <div>
                          <div className="uppercase tracking-widest text-gray-500">Volume/mo</div>
                          <div className="font-mono tabular-nums text-sm font-bold">{fmtUsd(c.monthlyVolumeUsd)}</div>
                        </div>
                        <div>
                          <div className="uppercase tracking-widest text-gray-500">Fiat cost</div>
                          <div className="font-mono tabular-nums text-sm font-bold">{c.fiatCostPct.toFixed(1)}%</div>
                        </div>
                        <div>
                          <div className="uppercase tracking-widest text-gray-500">Stablecoin</div>
                          <div className="font-mono tabular-nums text-sm font-bold text-[#00D26A]">{c.stablecoinCostPct.toFixed(1)}%</div>
                        </div>
                        <div>
                          <div className="uppercase tracking-widest text-gray-500">Savings</div>
                          <div className="font-mono tabular-nums text-sm font-bold">{savings} pts</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
          </div>

          <aside className="lg:sticky lg:top-20 self-start">
            {active ? (
              <div className="border-2 border-black bg-white p-6 shadow-[8px_8px_0_0_rgba(0,217,106,1)]">
                <div className="flex items-start justify-between mb-3 gap-4">
                  <div>
                    <div className="text-[10px] font-bold tracking-widest uppercase text-[#00D26A] mb-1">Corridor detail</div>
                    <h3 className="text-xl font-bold leading-tight">{active.fromCountry} → {active.toCountry}</h3>
                  </div>
                  <button onClick={() => setActive(null)} className="text-gray-500 hover:text-black" aria-label="Close detail">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-gray-700 mb-4 leading-relaxed">{active.note}</p>
                <dl className="text-sm space-y-3">
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Dominant stablecoin</dt>
                    <dd className="font-bold">{active.dominantStablecoin}</dd>
                  </div>
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Monthly volume</dt>
                    <dd className="font-mono tabular-nums">{fmtUsd(active.monthlyVolumeUsd)}</dd>
                  </div>
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Fiat cost</dt>
                    <dd className="font-mono tabular-nums">{active.fiatCostPct.toFixed(1)}%</dd>
                  </div>
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Stablecoin cost</dt>
                    <dd className="font-mono tabular-nums text-[#00D26A]">{active.stablecoinCostPct.toFixed(1)}%</dd>
                  </div>
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">FX implied</dt>
                    <dd className="font-mono tabular-nums">{fmtRate(active.fxImpliedRate, active.toCurrency)}</dd>
                  </div>
                  <div className="flex justify-between border-b border-gray-100 pb-2">
                    <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Baseline</dt>
                    <dd className="font-mono tabular-nums">{fmtRate(active.fxBaselineRate, active.toCurrency)}</dd>
                  </div>
                  {active.fxDeviationPct != null && (
                    <div className="flex justify-between">
                      <dt className="text-gray-500 text-[11px] uppercase tracking-widest">Deviation</dt>
                      <dd className={`font-mono tabular-nums ${Math.abs(active.fxDeviationPct) > 2 ? "text-red-600" : "text-gray-900"}`}>
                        {active.fxDeviationPct >= 0 ? "+" : ""}{active.fxDeviationPct.toFixed(2)}%
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <div className="border border-dashed border-gray-300 bg-gray-50 p-6 text-sm text-gray-600">
                Tap a corridor on the left to see live FX dispersion and the cost breakdown.
              </div>
            )}
            <div className="mt-4">
              <a
                href="/stablecoins"
                className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-gray-700 hover:text-[#00D26A] transition"
              >
                See the stablecoins driving these flows <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </aside>
        </div>
      </section>

      <MethodologyModal open={methodologyOpen} onClose={() => setMethodologyOpen(false)} />
    </div>
  );
}

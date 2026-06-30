import { trpc } from "@/lib/trpc";
import { StablecoinLogo } from "@/components/StablecoinLogo";
import { Link } from "wouter";
import { ShieldCheck, AlertTriangle, ArrowRight, Info } from "lucide-react";
import { methodologySummary, type SafetyGrade } from "@shared/safety-score";

/**
 * Homepage Safety Scores section — strategy pillar #1, "is this stablecoin safe?".
 * Real A–D grades from stablecoins.safetyLeaderboard. Replaces the old hardcoded
 * "Merton model" tile.
 */

const GRADE_STYLES: Record<SafetyGrade, string> = {
  A: "bg-[#00D26A] text-white border-[#00D26A]",
  B: "bg-[#5BB318] text-white border-[#5BB318]",
  C: "bg-[#F5A524] text-black border-[#F5A524]",
  D: "bg-[#E5484D] text-white border-[#E5484D]",
  UNRATED: "bg-gray-200 text-gray-600 border-gray-300",
};

function GradeBadge({ grade, size = "md" }: { grade: SafetyGrade; size?: "sm" | "md" }) {
  const dims = size === "sm" ? "w-8 h-8 text-sm" : "w-11 h-11 text-xl";
  return (
    <span
      className={`inline-flex items-center justify-center ${dims} border-2 font-bold shrink-0 ${GRADE_STYLES[grade]}`}
      aria-label={`Safety grade ${grade}`}
    >
      {grade === "UNRATED" ? "—" : grade}
    </span>
  );
}

function pillarSummary(s: any): string {
  // Prefer the reserves line when we have it (the strongest trust signal),
  // else the backing model, then how the peg/liquidity look.
  if (s.reserves?.score != null) return s.reserves.note;
  if (s.flags?.includes("depeg")) return s.stability.note;
  return s.backing.note;
}

function CoinRow({ coin, watch = false }: { coin: any; watch?: boolean }) {
  const s = coin.safety;
  return (
    <Link
      href={`/stablecoins/${coin.ticker}`}
      className="group flex items-center gap-3 bg-white border border-black p-3 hover:shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D26A]"
    >
      <StablecoinLogo imageUrl={coin.imageUrl} name={coin.name} ticker={coin.ticker} size="sm" className="flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="font-bold text-sm leading-tight truncate">{coin.ticker}</div>
        <div className="text-[11px] text-gray-500 truncate">{pillarSummary(s)}</div>
      </div>
      <div className="text-right shrink-0">
        <div className="font-mono text-xs text-gray-400 leading-none mb-1">{s.overall}<span className="text-gray-300">/100</span></div>
      </div>
      <GradeBadge grade={s.grade} />
    </Link>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 bg-white border border-black p-3 animate-pulse">
          <div className="w-6 h-6 rounded-full bg-gray-200" />
          <div className="flex-1"><div className="h-3 bg-gray-200 w-16 mb-1.5" /><div className="h-2 bg-gray-200 w-28" /></div>
          <div className="w-11 h-11 bg-gray-200" />
        </div>
      ))}
    </div>
  );
}

export function SafetyScoresSection() {
  const { data, isLoading } = trpc.stablecoins.safetyLeaderboard.useQuery(undefined, {
    staleTime: 60 * 60 * 1000,
    refetchInterval: 60 * 60 * 1000,
  });

  if (!isLoading && (!data || data.topRated.length === 0)) return null;

  return (
    <section className="py-12 bg-gray-50 border-y border-black">
      <div className="container">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-[#00D26A]" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Safety Scores</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Is your stablecoin <span className="text-[#00D26A]">safe</span>?
            </h2>
            <p className="mt-2 text-sm text-gray-600 max-w-xl leading-relaxed">
              Independent A–D grades for{" "}
              {data ? <span className="font-bold text-gray-900">{data.rated.toLocaleString()}</span> : "every"} stablecoins —
              scored on reserve transparency, backing, peg stability &amp; liquidity, and maturity.
            </p>
          </div>
          <Link
            href="/safety"
            className="hidden sm:inline-flex items-center gap-1 text-sm font-bold uppercase tracking-wide hover:text-[#00D26A] transition"
          >
            See all grades <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {isLoading || !data ? (
          <Skeleton />
        ) : (
          <>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Strongest</span>
              <span className="h-px flex-1 bg-gray-200" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.topRated.map((c) => (
                <CoinRow key={c.ticker} coin={c} />
              ))}
            </div>

            {data.watch.length > 0 && (
              <>
                <div className="flex items-center gap-2 mt-8 mb-3">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#E5484D]" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-gray-500">On watch</span>
                  <span className="h-px flex-1 bg-gray-200" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {data.watch.map((c) => (
                    <CoinRow key={c.ticker} coin={c} watch />
                  ))}
                </div>
              </>
            )}

            <div className="mt-6 flex items-start gap-2 text-[11px] text-gray-500 leading-relaxed max-w-3xl">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />
              <p>{methodologySummary()}</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

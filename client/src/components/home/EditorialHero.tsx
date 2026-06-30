/**
 * Editorial hero — the magazine cover above the fold.
 *
 * Leads with Stablecoin Intelligence's wedge: SAFETY. The headline names it, the dek poses the
 * question CoinMarketCap won't ("is your stablecoin actually safe?"), two CTAs
 * point at the grades + the directory, and a live stat bar + A–D safety-spread
 * strip prove the breadth. Numbers are live (getOverviewStats + the safety
 * leaderboard distribution, both server-cached; the leaderboard query is shared
 * with the SafetyScoresSection lower down, so it's one request).
 *
 * Text reveals on scroll (skipped under prefers-reduced-motion). The stat
 * cells have fixed heights so live values fill in with no layout shift.
 */

import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useRevealOnScroll, revealClasses } from "@/hooks/useRevealOnScroll";

const GRADE_COLORS: Record<"A" | "B" | "C" | "D", { bg: string; fg: string }> = {
  A: { bg: "#00D26A", fg: "#003d1f" },
  B: { bg: "#5BB318", fg: "#1c3300" },
  C: { bg: "#F5A524", fg: "#5a3a00" },
  D: { bg: "#E5484D", fg: "#ffffff" },
};

function compactUsd(n?: number | null): string {
  if (!n || n <= 0) return "—";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${Math.round(n / 1e9)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  return `$${Math.round(n).toLocaleString()}`;
}

const PAGE = {
  maxWidth: "var(--page-max-width)",
  marginLeft: "auto",
  marginRight: "auto",
  paddingLeft: "var(--page-gutter-mobile)",
  paddingRight: "var(--page-gutter-mobile)",
} as const;

export function EditorialHero({ stablecoinCount }: { stablecoinCount?: number }) {
  const pill = useRevealOnScroll<HTMLDivElement>({ once: true, threshold: 0.4 });
  const heading = useRevealOnScroll<HTMLHeadingElement>({ once: true, threshold: 0.3 });
  const dek = useRevealOnScroll<HTMLParagraphElement>({ once: true, threshold: 0.3 });

  // Both server-cached; the leaderboard query is deduped with SafetyScoresSection.
  const { data: lb } = trpc.stablecoins.safetyLeaderboard.useQuery(undefined, {
    staleTime: 60 * 60 * 1000,
  });
  const { data: stats } = trpc.stablecoins.getOverviewStats.useQuery(undefined, {
    staleTime: 30 * 60 * 1000,
  });

  const total = stats?.totalCount ?? lb?.total ?? stablecoinCount;
  const graded = lb?.rated;
  const mcap = stats?.totalMarketCap;
  const dist = lb?.distribution;
  const num = (n?: number | null) => (n != null ? n.toLocaleString() : "—");

  const statCells = [
    { v: num(total), l: "Stablecoins tracked" },
    { v: num(graded), l: "Safety-graded" },
    { v: compactUsd(mcap), l: "Total market cap" },
    { v: "50+", l: "Chains" },
  ];

  return (
    <section className="relative border-b border-black bg-white">
      {/* Headline block */}
      <div className="relative min-h-[300px] sm:min-h-[360px]">
        <div style={PAGE} className="relative z-10 py-14 sm:py-16">
          <div
            ref={pill.ref}
            className={`inline-flex items-center gap-2 px-3 py-1 border border-black bg-white text-[10px] sm:text-xs font-bold tracking-widest uppercase mb-6 ${revealClasses(pill.revealed)}`}
          >
            <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
            Tracking {total ? total.toLocaleString() : "every"} stablecoin{total === 1 ? "" : "s"} across 50+ chains
          </div>
          <h1
            ref={heading.ref}
            className={`text-4xl sm:text-6xl lg:text-7xl font-bold leading-[0.95] tracking-tight ${revealClasses(heading.revealed)}`}
          >
            STABLECOIN NEWS, DATA{" "}
            <span className="text-[#00D26A] whitespace-nowrap">&amp; SAFETY.</span>
          </h1>
          <p
            ref={dek.ref}
            className={`mt-5 text-base sm:text-lg text-gray-600 max-w-2xl leading-relaxed ${revealClasses(dek.revealed)}`}
          >
            The one question CoinMarketCap won&rsquo;t answer:{" "}
            <span className="font-bold text-black">is your stablecoin actually safe?</span>{" "}
            Independent A&ndash;D grades on every coin &mdash; backed by the news, data, and voices moving the economy.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/safety"
              className="inline-flex items-center gap-2 bg-[#00D26A] text-black font-bold text-sm px-5 py-3 border-2 border-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:shadow-[2px_2px_0_0_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] transition-all uppercase tracking-wide"
            >
              Check safety grades →
            </Link>
            <Link
              href="/stablecoins"
              className="inline-flex items-center gap-2 bg-white text-black font-bold text-sm px-5 py-3 border-2 border-black hover:bg-gray-50 transition-colors uppercase tracking-wide"
            >
              Browse all {total ? total.toLocaleString() : ""} →
            </Link>
          </div>
        </div>
      </div>

      {/* Stat bar — 1px gaps over a black/10 bg draw the dividers at any breakpoint */}
      <div style={PAGE} className="relative z-10">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-black/10 border-t border-black">
          {statCells.map((s) => (
            <div key={s.l} className="bg-white py-3.5 sm:py-4 pr-3">
              <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums leading-none">{s.v}</div>
              <div className="text-[9px] sm:text-[10px] font-bold tracking-widest uppercase text-gray-400 mt-1.5">{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Safety-spread strip — the live A–D distribution, a badge no competitor has */}
      {dist && (
        <div style={PAGE} className="relative z-10">
          <div className="flex items-center gap-3 sm:gap-4 border-t border-black/15 py-2.5 text-[10px] font-bold tracking-wider uppercase text-gray-500 overflow-x-auto">
            <span className="text-gray-400 shrink-0">Safety spread</span>
            {(["A", "B", "C", "D"] as const).map((g) => (
              <span key={g} className="inline-flex items-center gap-1.5 shrink-0">
                <span
                  className="w-4 h-4 inline-flex items-center justify-center border border-black text-[9px] leading-none"
                  style={{ background: GRADE_COLORS[g].bg, color: GRADE_COLORS[g].fg }}
                >
                  {g}
                </span>
                {(dist[g] ?? 0).toLocaleString()}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

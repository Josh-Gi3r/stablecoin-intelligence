import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { ShieldCheck, Info, Code2 } from "lucide-react";
import { SAFETY_GRADE_META, methodologySummary, type SafetyGrade, type SafetySubScore } from "@shared/safety-score";

/**
 * Coin-detail Safety Score panel — the full breakdown behind the homepage grade.
 * Self-contained: fetches stablecoins.getSafetyScore for the ticker.
 */

const GRADE_BADGE: Record<SafetyGrade, string> = {
  A: "bg-[#00D26A] text-white border-[#00D26A]",
  B: "bg-[#5BB318] text-white border-[#5BB318]",
  C: "bg-[#F5A524] text-black border-[#F5A524]",
  D: "bg-[#E5484D] text-white border-[#E5484D]",
  UNRATED: "bg-gray-200 text-gray-600 border-gray-300",
};

const FLAG_META: Record<string, { label: string; tone: "red" | "amber" | "gray" }> = {
  depeg: { label: "Off peg", tone: "red" },
  "no-reserves": { label: "No reserve attestation", tone: "gray" },
  dormant: { label: "Dormant", tone: "gray" },
  "new-launch": { label: "New launch", tone: "amber" },
  algorithmic: { label: "Algorithmic", tone: "amber" },
  deprecated: { label: "Deprecated", tone: "red" },
  institutional: { label: "Institutional", tone: "gray" },
};
const FLAG_TONE: Record<string, string> = {
  red: "bg-red-50 text-red-700 border-red-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  gray: "bg-gray-100 text-gray-600 border-gray-200",
};

function pillarColor(score: number | null): string {
  if (score == null) return "bg-gray-300";
  return score >= 80 ? "bg-[#00D26A]" : score >= 60 ? "bg-[#5BB318]" : score >= 40 ? "bg-[#F5A524]" : "bg-[#E5484D]";
}

function Pillar({ label, sub, weight }: { label: string; sub: SafetySubScore; weight: number }) {
  const pct = sub.score == null ? 0 : Math.max(0, Math.min(100, sub.score));
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-700">
          {label}
          {weight > 0 && <span className="text-gray-400 font-normal"> · {Math.round(weight * 100)}%</span>}
        </span>
        <span className="text-xs font-mono text-gray-500">
          {sub.score == null ? "not tracked" : `${Math.round(sub.score)}/100`}
        </span>
      </div>
      <div className="h-1.5 bg-gray-100 border border-gray-200 overflow-hidden">
        <div className={`h-full ${pillarColor(sub.score)} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-gray-500 mt-1 leading-snug">{sub.note}</p>
    </div>
  );
}

export function SafetyPanel({ ticker }: { ticker: string }) {
  const { data, isLoading } = trpc.stablecoins.getSafetyScore.useQuery(
    { ticker },
    { staleTime: 30 * 60 * 1000, enabled: !!ticker },
  );
  const [copied, setCopied] = useState(false);

  if (isLoading) {
    return (
      <div className="bg-white border border-black p-5 animate-pulse">
        <div className="h-3 bg-gray-200 w-24 mb-4" />
        <div className="flex gap-3 mb-4"><div className="w-14 h-14 bg-gray-200" /><div className="flex-1"><div className="h-4 bg-gray-200 w-20 mb-2" /><div className="h-3 bg-gray-200 w-32" /></div></div>
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-6 bg-gray-100" />)}</div>
      </div>
    );
  }
  if (!data?.safety) return null;
  const s = data.safety;
  const meta = SAFETY_GRADE_META[s.grade];
  const embedTicker = ticker.toUpperCase();
  const embedCode = `<a href="https://example.com/stablecoins/${ticker.toLowerCase()}"><img src="https://example.com/embed/safety/${embedTicker}.svg" alt="Stablecoin Intelligence Safety grade — ${embedTicker}" width="220" height="64"></a>`;
  const copyEmbed = () => {
    navigator.clipboard?.writeText(embedCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <div className="bg-white border border-black p-5">
      <div className="flex items-center gap-2 mb-4">
        <ShieldCheck className="w-4 h-4 text-[#00D26A]" />
        <h3 className="text-xs font-bold text-gray-700 uppercase tracking-widest">Safety Score</h3>
      </div>

      <div className="flex items-center gap-4 mb-4">
        <span className={`inline-flex items-center justify-center w-16 h-16 border-2 font-bold text-3xl shrink-0 ${GRADE_BADGE[s.grade]}`}>
          {s.grade === "UNRATED" ? "—" : s.grade}
        </span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-tight">{meta.label}</div>
          <div className="text-sm text-gray-500">
            {s.overall != null ? <><span className="font-mono font-bold text-gray-900">{s.overall}</span><span className="text-gray-400">/100</span></> : "No public market"}
            <span className="text-gray-300"> · </span>
            <span className="capitalize">{s.confidence} confidence</span>
          </div>
        </div>
      </div>

      {s.flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {s.flags.map((f) => {
            const m = FLAG_META[f] ?? { label: f, tone: "gray" as const };
            return (
              <span key={f} className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 border ${FLAG_TONE[m.tone]}`}>
                {m.label}
              </span>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <Pillar label="Reserves" sub={s.reserves} weight={s.weights.reserves} />
        <Pillar label="Backing & regulation" sub={s.backing} weight={s.weights.backing} />
        <Pillar label="Peg & liquidity" sub={s.stability} weight={s.weights.stability} />
        <Pillar label="Maturity" sub={s.maturity} weight={s.weights.maturity} />
      </div>

      {s.reservesAsOf && (
        <p className="text-[11px] text-gray-400 mt-4">Reserve data as of {new Date(s.reservesAsOf).toLocaleDateString()}.</p>
      )}

      <div className="mt-4 pt-3 border-t border-gray-100 flex items-start gap-2 text-[11px] text-gray-500 leading-relaxed">
        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />
        <p>
          {methodologySummary()}{" "}
          <Link href="/safety/methodology" className="font-bold text-gray-700 hover:text-[#00D26A] underline whitespace-nowrap">Full methodology →</Link>
        </p>
      </div>

      <details className="mt-3 pt-3 border-t border-gray-100">
        <summary className="text-[11px] font-bold uppercase tracking-wider text-gray-500 cursor-pointer hover:text-gray-700 select-none flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5" /> Embed this grade
        </summary>
        <div className="mt-2.5">
          <img
            src={`/embed/safety/${embedTicker}.svg`}
            alt={`Stablecoin Intelligence Safety grade — ${embedTicker}`}
            width={220}
            height={64}
            className="border border-gray-200 mb-2"
            loading="lazy"
          />
          <div className="relative">
            <pre className="text-[10px] bg-gray-50 border border-gray-200 p-2 pr-14 overflow-x-auto text-gray-600 whitespace-pre-wrap break-all leading-snug">{embedCode}</pre>
            <button
              type="button"
              onClick={copyEmbed}
              className="absolute top-1.5 right-1.5 text-[10px] font-bold uppercase tracking-wide px-2 py-1 bg-black text-white hover:bg-gray-800 transition-colors"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}

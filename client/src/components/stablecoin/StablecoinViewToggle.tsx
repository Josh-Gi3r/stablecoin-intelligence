import { Rows3, BarChart3 } from "lucide-react";

// "cards" stays in the type for back-compat with old URLs (?v=cards) and
// stale localStorage entries — the resolver in Stablecoins.tsx silently
// migrates them to "table". The toggle UI only exposes the two surviving
// modes (Josh 2026-05-27: "we shouldnt even have cards").
export type StablecoinViewMode = "table" | "cards" | "minicharts";

const OPTIONS: { mode: StablecoinViewMode; label: string; Icon: typeof Rows3 }[] = [
  { mode: "table",      label: "Table",       Icon: Rows3 },
  { mode: "minicharts", label: "Mini-charts", Icon: BarChart3 },
];

export function StablecoinViewToggle({
  mode,
  onChange,
  className = "",
}: {
  mode: StablecoinViewMode;
  onChange: (m: StablecoinViewMode) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex border-2 border-black overflow-hidden ${className}`}>
      {OPTIONS.map(({ mode: m, label, Icon }, i) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
            i > 0 ? 'border-l-2 border-black' : ''
          } ${mode === m ? "bg-black text-white" : "bg-white hover:bg-gray-100"}`}
          aria-pressed={mode === m}
        >
          <Icon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

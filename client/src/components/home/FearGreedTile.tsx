import { trpc } from "@/lib/trpc";

const READING_COLORS = {
  positive: "text-[#00D26A]",
  neutral:  "text-gray-700",
  warning:  "text-orange-600",
  negative: "text-red-600",
} as const;

const TRACK_COLORS = {
  positive: "bg-[#00D26A]",
  neutral:  "bg-gray-600",
  warning:  "bg-orange-500",
  negative: "bg-red-600",
} as const;

/**
 * Compact Stablecoin Fear & Greed tile. Reuses the indices.getAll feed so
 * the reading stays in sync with the homepage IndicesStrip. Designed to slot
 * into the Stablecoins page alongside the other top-level stats.
 */
export function FearGreedTile() {
  const { data: indices } = trpc.indices.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  const fg = (indices ?? []).find((i: any) => i?.key === "fear-greed");
  const color = (fg?.readingColor as keyof typeof READING_COLORS) ?? "neutral";
  const value = fg?.value;
  const ready = typeof value === "number" && value > 0;

  return (
    <div className="bg-white border-2 border-black p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      <div className="flex items-center justify-between mb-3">
        <div className="text-[11px] font-bold tracking-widest uppercase text-gray-600">
          Stablecoin Trust &amp; Fear
        </div>
        <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
      </div>

      {ready ? (
        <>
          <div className="font-mono tabular-nums text-4xl font-bold leading-none mb-1">
            {value.toFixed(value >= 100 ? 0 : 1)}
          </div>
          <div className={`text-xs font-bold tracking-wider uppercase mb-3 ${READING_COLORS[color]}`}>
            {fg!.reading}
          </div>
          <div className="relative w-full h-1.5 bg-gray-100">
            <div
              className={`absolute top-0 left-0 h-full ${TRACK_COLORS[color]}`}
              style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
            />
          </div>
          <p className="text-[10px] text-gray-500 mt-2 leading-tight">{fg!.description}</p>
        </>
      ) : (
        <>
          <div className="font-mono tabular-nums text-2xl font-bold text-gray-400 leading-none mb-1">
            Refreshing
          </div>
          <div className="text-xs font-bold tracking-wider uppercase text-gray-400 mb-3">
            Updating data
          </div>
          <div className="h-1.5" />
          <p className="text-[10px] text-gray-500 mt-2 leading-tight">
            Sentiment across major stablecoin news
          </p>
        </>
      )}
    </div>
  );
}

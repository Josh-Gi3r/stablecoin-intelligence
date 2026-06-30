import { useLocation } from 'wouter';
import { GitCompare, X } from 'lucide-react';

export function CompareFloatingCTA({
  selected,
  onRemove,
  onClear,
}: {
  selected: { ticker: string; slug: string }[];
  onRemove: (ticker: string) => void;
  onClear: () => void;
}) {
  const [, setLocation] = useLocation();
  if (selected.length < 2) return null;

  const slug = selected.map((s) => (s.slug || s.ticker).toLowerCase()).join('-vs-');

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] sm:max-w-md border-2 border-black bg-white shadow-[6px_6px_0_0_rgba(0,217,106,1)] p-3">
      <div className="flex items-center justify-between mb-2 gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
          <GitCompare className="h-4 w-4" />
          Compare {selected.length}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-mono uppercase text-gray-500 hover:text-red-600 underline underline-offset-2"
        >
          Clear
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {selected.map((s) => (
          <button
            key={s.ticker}
            type="button"
            onClick={() => onRemove(s.ticker)}
            className="inline-flex items-center gap-1 border border-black px-2 py-0.5 text-[11px] font-mono uppercase hover:bg-gray-100"
          >
            {s.ticker}
            <X className="h-3 w-3" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setLocation(`/vs/${slug}`)}
        className="w-full bg-black text-white px-3 py-2 text-xs font-bold uppercase tracking-widest hover:bg-[#00D26A] transition"
      >
        Compare side-by-side →
      </button>
    </div>
  );
}

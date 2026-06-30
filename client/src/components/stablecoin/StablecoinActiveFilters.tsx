import { X } from 'lucide-react';
import {
  describeFilter,
  type StablecoinFilterState,
} from '@/lib/stablecoin-filters';

/**
 * Renders one chip per active filter with an inline clear button, plus a
 * "Clear all" affordance when ≥ 2 filters are set. Hidden completely when no
 * filters are active.
 */
export function StablecoinActiveFilters({
  state,
  onClear,
  onClearAll,
}: {
  state: StablecoinFilterState;
  onClear: (key: keyof StablecoinFilterState) => void;
  onClearAll: () => void;
}) {
  const keys: (keyof StablecoinFilterState)[] = [
    'region',
    'currency',
    'network',
    'backing',
    'license',
    'yieldMin',
    'yieldMax',
    'mcapMin',
    'mcapMax',
    'pegDevMaxBps',
    'watchlistOnly',
    'search',
  ];
  const active = keys.filter((k) => describeFilter(k, state) !== null);
  if (active.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {active.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onClear(k)}
          className="inline-flex items-center gap-1 border border-black bg-white px-2 py-1 text-xs font-mono uppercase tracking-wider hover:bg-gray-100"
        >
          {describeFilter(k, state)}
          <X className="h-3 w-3" />
        </button>
      ))}
      {active.length >= 2 && (
        <button
          type="button"
          onClick={onClearAll}
          className="text-xs font-mono uppercase tracking-wider font-bold text-red-600 hover:text-red-800 underline underline-offset-2"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

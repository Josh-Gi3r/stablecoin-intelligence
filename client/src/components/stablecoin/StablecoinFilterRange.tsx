import { useEffect, useId, useRef, useState } from 'react';

/**
 * Single-handle threshold slider (e.g. "Yield ≥ N", "Peg dev ≤ N bps").
 *
 * Uses a local visual value while dragging and only commits to the parent
 * (re-filter trigger) on a 200ms debounce or mouse/touch release. Without
 * this the 500-row table re-renders on every pixel of drag and the slider
 * becomes unusable.
 */
export function StablecoinFilterRange({
  label,
  unit,
  min,
  max,
  step,
  value,
  onChange,
  scale = 'linear',
  compareDirection = 'gte',
  formatValue,
}: {
  label: string;
  unit?: string;
  min: number;
  max: number;
  step?: number;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  scale?: 'linear' | 'log';
  compareDirection?: 'gte' | 'lte';
  formatValue?: (v: number) => string;
}) {
  const id = useId();
  const active = value !== undefined;
  const display = (v: number) => (formatValue ? formatValue(v) : `${v}${unit ?? ''}`);

  // Slider operates in linear space; transform on display + value for log scale.
  const toSlider = (real: number | undefined) =>
    scale === 'log'
      ? real != null ? Math.log10(Math.max(real, 1)) : Math.log10(Math.max(min, 1))
      : real ?? min;
  const fromSlider = (raw: number) => (scale === 'log' ? Math.pow(10, raw) : raw);

  const sliderMin = scale === 'log' ? Math.log10(Math.max(min, 1)) : min;
  const sliderMax = scale === 'log' ? Math.log10(Math.max(max, 1)) : max;
  const sliderStep = step ?? (scale === 'log' ? 0.1 : 1);

  // Local state for the visual handle position. Keeps drag smooth.
  const [localSlider, setLocalSlider] = useState<number>(() => toSlider(value));
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset local state when external value changes (e.g. Clear all).
  useEffect(() => {
    setLocalSlider(toSlider(value));
    // toSlider depends on `value`; no need to memoize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, scale, min]);

  // Cleanup pending debounce on unmount.
  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const commit = (raw: number) => {
    onChange(fromSlider(raw));
  };

  const handleSlide = (raw: number) => {
    setLocalSlider(raw);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => commit(raw), 200);
  };

  // Commit immediately on release so it always settles.
  const handleCommitNow = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    commit(localSlider);
  };

  const visualReal = fromSlider(localSlider);

  return (
    <div
      className={`inline-flex items-center gap-2 border-2 border-black px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition ${
        active ? 'bg-[#00D26A]/15' : 'bg-white'
      }`}
    >
      <label htmlFor={id} className="font-bold cursor-pointer select-none whitespace-nowrap">
        {label} {compareDirection === 'gte' ? '≥' : '≤'} {display(active ? visualReal : (compareDirection === 'gte' ? min : max))}
      </label>
      <input
        id={id}
        type="range"
        min={sliderMin}
        max={sliderMax}
        step={sliderStep}
        value={localSlider}
        onChange={(e) => handleSlide(parseFloat(e.target.value))}
        onMouseUp={handleCommitNow}
        onTouchEnd={handleCommitNow}
        onKeyUp={handleCommitNow}
        className="w-24 sm:w-32 accent-[#00D26A]"
      />
      {active && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-gray-500 hover:text-black"
          aria-label={`Clear ${label}`}
        >
          ×
        </button>
      )}
    </div>
  );
}

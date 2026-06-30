import { useEffect, useMemo, useRef, useState } from "react";

export type PricePoint = { time: number; price: number };

export type DragRangeSelection = {
  startTime: number;
  endTime: number;
  startPrice: number;
  endPrice: number;
  minPrice: number;
  maxPrice: number;
  pctChange: number;
};

type Props = {
  data: PricePoint[];
  height?: number;
  /** Line stroke color. */
  color?: string;
  /** Called whenever the user finishes a drag with a non-trivial selection. */
  onRangeSelected?: (sel: DragRangeSelection | null) => void;
};

/**
 * Drag-range chart. Renders a compact SVG line of the supplied price history
 * and lets the user click and drag across it to select a custom range. The
 * selected window emits via `onRangeSelected` so callers can update their
 * stat readouts without needing to know the chart internals.
 *
 * No external chart library, keeps the bundle light.
 */
export function DragRangeChart({ data, height = 220, color = "#00D26A", onRangeSelected }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const { points, polyline, minPrice, maxPrice } = useMemo(() => {
    if (!data || data.length === 0) {
      return { points: [] as { x: number; y: number; p: PricePoint }[], polyline: "", minPrice: 0, maxPrice: 0 };
    }
    const min = Math.min(...data.map((d) => d.price));
    const max = Math.max(...data.map((d) => d.price));
    const range = max - min || 1;
    const last = data.length - 1;
    const pts = data.map((d, i) => ({
      x: (i / Math.max(1, last)) * 100,
      y: 100 - ((d.price - min) / range) * 100,
      p: d,
    }));
    return {
      points: pts,
      polyline: pts.map((p) => `${p.x},${p.y}`).join(" "),
      minPrice: min,
      maxPrice: max,
    };
  }, [data]);

  function toIndex(clientX: number): number | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * (data.length - 1));
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    const i = toIndex(e.clientX);
    if (i == null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(i);
    setDragEnd(i);
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const i = toIndex(e.clientX);
    if (i == null) return;
    setHover(i);
    if (dragStart != null) setDragEnd(i);
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (dragStart == null || dragEnd == null) return;
    const a = Math.min(dragStart, dragEnd);
    const b = Math.max(dragStart, dragEnd);
    if (b - a <= 1) {
      setDragStart(null);
      setDragEnd(null);
      onRangeSelected?.(null);
      return;
    }
    const slice = data.slice(a, b + 1);
    const min = Math.min(...slice.map((d) => d.price));
    const max = Math.max(...slice.map((d) => d.price));
    const sel: DragRangeSelection = {
      startTime: slice[0].time,
      endTime: slice[slice.length - 1].time,
      startPrice: slice[0].price,
      endPrice: slice[slice.length - 1].price,
      minPrice: min,
      maxPrice: max,
      pctChange: slice[0].price > 0 ? ((slice[slice.length - 1].price - slice[0].price) / slice[0].price) * 100 : 0,
    };
    onRangeSelected?.(sel);
  }

  function clear() {
    setDragStart(null);
    setDragEnd(null);
    onRangeSelected?.(null);
  }

  // Emit live selection while dragging so the stat strip below updates in
  // real time without waiting for pointer release.
  useEffect(() => {
    if (dragStart == null || dragEnd == null) return;
    const a = Math.min(dragStart, dragEnd);
    const b = Math.max(dragStart, dragEnd);
    if (b - a <= 1) return;
    const slice = data.slice(a, b + 1);
    if (slice.length < 2) return;
    const min = Math.min(...slice.map((d) => d.price));
    const max = Math.max(...slice.map((d) => d.price));
    onRangeSelected?.({
      startTime: slice[0].time,
      endTime: slice[slice.length - 1].time,
      startPrice: slice[0].price,
      endPrice: slice[slice.length - 1].price,
      minPrice: min,
      maxPrice: max,
      pctChange: slice[0].price > 0 ? ((slice[slice.length - 1].price - slice[0].price) / slice[0].price) * 100 : 0,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragStart, dragEnd]);

  if (data.length === 0) {
    return <div className="text-xs text-gray-400 italic">No price history</div>;
  }

  const selA = dragStart != null && dragEnd != null ? Math.min(dragStart, dragEnd) : null;
  const selB = dragStart != null && dragEnd != null ? Math.max(dragStart, dragEnd) : null;
  const selXa = selA != null ? (selA / Math.max(1, data.length - 1)) * 100 : null;
  const selXb = selB != null ? (selB / Math.max(1, data.length - 1)) * 100 : null;
  const hoverPoint = hover != null ? points[hover] : null;

  return (
    <div className="w-full select-none">
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="w-full cursor-crosshair touch-none"
        style={{ height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setHover(null)}
      >
        {/* Background grid */}
        <g stroke="#e5e7eb" strokeWidth="0.2" vectorEffect="non-scaling-stroke">
          <line x1="0" y1="25" x2="100" y2="25" />
          <line x1="0" y1="50" x2="100" y2="50" />
          <line x1="0" y1="75" x2="100" y2="75" />
        </g>

        {/* Selection band */}
        {selXa != null && selXb != null && (
          <rect x={selXa} y="0" width={selXb - selXa} height="100" fill="#00D26A" fillOpacity="0.12" />
        )}

        {/* Line */}
        <polyline points={polyline} fill="none" stroke={color} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />

        {/* Hover crosshair */}
        {hoverPoint && (
          <line x1={hoverPoint.x} y1="0" x2={hoverPoint.x} y2="100" stroke="#9ca3af" strokeWidth="0.4" vectorEffect="non-scaling-stroke" strokeDasharray="2 2" />
        )}
      </svg>
      <div className="flex items-center justify-between mt-2 text-[11px] text-gray-500 font-mono">
        <span>Min ${minPrice.toFixed(4)}</span>
        <span>Drag across the chart to pick a range</span>
        <span>Max ${maxPrice.toFixed(4)}</span>
      </div>
      {(selA != null && selB != null && selB - selA > 1) && (
        <div className="mt-2 text-right">
          <button
            type="button"
            onClick={clear}
            className="text-[11px] uppercase tracking-widest text-gray-700 hover:text-[#00D26A] font-bold"
          >
            Clear selection
          </button>
        </div>
      )}
    </div>
  );
}

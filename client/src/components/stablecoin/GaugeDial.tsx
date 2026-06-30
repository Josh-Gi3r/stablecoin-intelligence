/**
 * GaugeDial — the canonical index gauge used across the site.
 *
 * Used on the Stablecoins page (gauge strip above the main table) and on
 * the homepage IndicesStrip so PEG HEALTH / FEAR & GREED / CORRIDOR STRESS
 * / EM LIQUIDITY look identical wherever they appear. Don't fork; if you
 * need a variant, add a prop here.
 *
 * Visual: semicircle with red→yellow→lime→green risk zones, a black needle
 * pointing at the current value, and the numeric value rendered in the
 * bowl. Reading label ("STEADY", "CAUTION", …) renders below in the colour
 * of the current reading band.
 */

import { memo } from "react";

export type GaugeDialColor = "positive" | "neutral" | "warning" | "negative";

type Props = {
  value: number;
  label: string;
  reading: string;
  color: GaugeDialColor;
};

function GaugeDialImpl({ value, label, reading, color }: Props) {
  const clampedValue = Math.max(0, Math.min(100, value));
  // Semicircle: from 180° (left) to 0° (right). Needle angle is interpolated.
  const angle = 180 - (clampedValue / 100) * 180;
  const rad = (angle * Math.PI) / 180;
  const cx = 60;
  const cy = 55;
  const r = 42;
  const nx = cx + r * Math.cos(rad);
  const ny = cy - r * Math.sin(rad);

  const trackColor =
    color === "positive"
      ? "#00D26A"
      : color === "warning"
        ? "#f59e0b"
        : color === "negative"
          ? "#ef4444"
          : "#6b7280";

  function arcPath(startPct: number, endPct: number) {
    const startAngle = ((180 - (startPct / 100) * 180) * Math.PI) / 180;
    const endAngle = ((180 - (endPct / 100) * 180) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy - r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy - r * Math.sin(endAngle);
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  }

  return (
    <div className="flex flex-col items-center" role="img" aria-label={`${label}: ${value}${reading ? `, ${reading}` : ''}`}>
      <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1 text-center leading-tight">
        {label}
      </div>
      <svg width="120" height="80" viewBox="0 0 120 80" aria-hidden="true">
        {/* Background arc */}
        <path d={arcPath(0, 100)} fill="none" stroke="#e5e7eb" strokeWidth="6" strokeLinecap="round" />
        {/* Colored risk-zone segments */}
        <path d={arcPath(0, 25)} fill="none" stroke="#ef4444" strokeWidth="6" strokeLinecap="butt" />
        <path d={arcPath(25, 50)} fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="butt" />
        <path d={arcPath(50, 75)} fill="none" stroke="#84cc16" strokeWidth="6" strokeLinecap="butt" />
        <path d={arcPath(75, 100)} fill="none" stroke="#00D26A" strokeWidth="6" strokeLinecap="butt" />
        {/* Needle */}
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#111" strokeWidth="2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="3" fill="#111" />
        {/* Value */}
        <text
          x={cx}
          y={cy + 16}
          textAnchor="middle"
          fontSize="16"
          fontWeight="900"
          fontFamily="monospace"
          fill="#111"
        >
          {value.toFixed(1)}
        </text>
      </svg>
      <div
        className="font-mono text-[9px] uppercase tracking-widest font-bold mt-0.5"
        style={{ color: trackColor }}
      >
        {reading}
      </div>
    </div>
  );
}

export const GaugeDial = memo(GaugeDialImpl);

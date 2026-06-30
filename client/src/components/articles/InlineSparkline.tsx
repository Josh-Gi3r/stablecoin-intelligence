/**
 * Inline stablecoin chip — renders a tiny sparkline + 24h change next to
 * a ticker mention in article body text. Source data comes from the same
 * `getPrices` query the homepage ticker uses.
 *
 * Use `transformInlineChildren` to walk a React children tree and replace
 * ticker mentions (`USDT`, `USDC`, etc.) with `<InlineSparkline>` chips.
 */

import React from "react";

export interface CoinSeries {
  ticker: string;
  sparkline: number[] | null;
  change24h: number | null;
  price: number | null;
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (!data || data.length < 2) return null;
  const w = 44;
  const h = 14;
  let min = Infinity;
  let max = -Infinity;
  for (const v of data) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = max - min || 1;
  const pts: string[] = [];
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((data[i] - min) / range) * (h - 2) - 1;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="inline-block align-middle"
      aria-hidden
    >
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InlineSparkline({ data }: { data: CoinSeries }) {
  const change = data.change24h;
  const up = (change ?? 0) >= 0;
  const color = up ? "#00A85B" : "#DC2626";

  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 bg-black text-white align-baseline text-[0.78em] font-mono leading-none whitespace-nowrap">
      <span className="font-bold tracking-wider">{data.ticker}</span>
      {data.sparkline && data.sparkline.length > 1 && (
        <Sparkline data={data.sparkline} color={up ? "#00D26A" : "#FCA5A5"} />
      )}
      {change != null && (
        <span style={{ color: up ? "#00D26A" : "#FCA5A5" }} className="font-semibold">
          {up ? "+" : ""}
          {change.toFixed(2)}%
        </span>
      )}
    </span>
  );
}

export function buildTickerIndex(
  coins: Array<{ symbol: string; sparkline?: number[] | null; price_change_percentage_24h?: number | null; current_price?: number | null }>,
): Map<string, CoinSeries> {
  const idx = new Map<string, CoinSeries>();
  for (const c of coins) {
    if (!c.symbol) continue;
    const upper = c.symbol.toUpperCase();
    if (upper.length < 3) continue;
    idx.set(upper, {
      ticker: upper,
      sparkline: c.sparkline ?? null,
      change24h: c.price_change_percentage_24h ?? null,
      price: c.current_price ?? null,
    });
  }
  return idx;
}

function splitTextByTicker(text: string, index: Map<string, CoinSeries>): React.ReactNode {
  if (index.size === 0) return text;
  const tickers = Array.from(index.keys());
  const pattern = new RegExp(`\\b(${tickers.join("|")})\\b`, "g");
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyN = 0;
  const seen = new Set<string>();
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    const ticker = match[1];
    if (seen.has(ticker)) {
      parts.push(ticker);
    } else {
      const series = index.get(ticker);
      if (series) {
        parts.push(<InlineSparkline key={`s-${ticker}-${keyN++}`} data={series} />);
        seen.add(ticker);
      } else {
        parts.push(ticker);
      }
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  if (parts.length <= 1) return text;
  return <>{parts}</>;
}

const SKIP_TYPES = new Set(["a", "code", "pre", "InlineSparkline"]);

export function transformInlineChildren(
  children: React.ReactNode,
  index: Map<string, CoinSeries>,
): React.ReactNode {
  if (index.size === 0) return children;
  return React.Children.map(children, (child, i) => {
    if (typeof child === "string") {
      return splitTextByTicker(child, index);
    }
    if (typeof child === "number" || child == null || typeof child === "boolean") {
      return child;
    }
    if (React.isValidElement(child)) {
      const type = typeof child.type === "string" ? child.type : (child.type as { displayName?: string; name?: string }).displayName || (child.type as { name?: string }).name || "";
      if (SKIP_TYPES.has(type)) return child;
      const inner = (child.props as { children?: React.ReactNode }).children;
      if (inner == null) return child;
      return React.cloneElement(child, { key: child.key ?? i } as Record<string, unknown>, transformInlineChildren(inner, index));
    }
    return child;
  });
}

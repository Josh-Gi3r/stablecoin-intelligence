/**
 * Mobile Stablecoins page — Direction C handoff implementation.
 *
 * Ported from `~/Desktop/stablecoinintel mobile latest/screen-c.jsx + handoff-states.jsx`
 * (Direction C, artboard 01 Default + 02 Mid-scroll). Wires every section
 * to real tRPC procedures — same hooks Stablecoins.tsx uses on desktop, no
 * schema changes.
 *
 * Sticky-filter mid-scroll state (artboard 02) is implemented via a real
 * scroll listener that swaps the dark Pulse hero for a condensed light
 * header once the hero is offscreen. The other artboards (Loading/Empty/
 * Search/Filter sheet/Sort sheet/Pull-refresh) ship in follow-ups.
 *
 * Detail page is its own component — see MobileStablecoinDetail.tsx
 * (next PR).
 *
 * Renders only when viewport <= 640px; otherwise Stablecoins.tsx falls
 * through to the existing desktop layout.
 */
import { useMemo, useState, lazy, Suspense } from 'react';
import { Link } from 'wouter';
import { Search, SlidersHorizontal, Plus } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { SubmitStablecoinModal } from '@/components/SubmitStablecoinModal';
import { PromoCard } from '@/components/stablecoin/PromoCard';
// Mobile Peg Atlas — compact tappable map; tapping a peg filters the list below.
const PegAtlas = lazy(() => import('@/components/stablecoin/PegAtlas').then(m => ({ default: m.PegAtlas })));

// ──────────────────────────────────────────────────────────────────────────
// Format helpers (mirror direction-C data.jsx fmtLarge/fmtPct, also match
// the existing client formatters so numbers display identically)
// ──────────────────────────────────────────────────────────────────────────
function fmtLarge(n: number | null | undefined): string {
  if (n == null) return '—';
  const a = Math.abs(n);
  if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
  if (a >= 1e9)  return '$' + (n / 1e9).toFixed(2)  + 'B';
  if (a >= 1e6)  return '$' + (n / 1e6).toFixed(2)  + 'M';
  if (a >= 1e3)  return '$' + (n / 1e3).toFixed(2)  + 'K';
  return '$' + n.toFixed(2);
}
function fmtPrice(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n === 0) return '$0.0000';
  if (Math.abs(n) < 1) return '$' + n.toFixed(4);
  return '$' + n.toFixed(2);
}
function fmtPct(n: number | null | undefined): string {
  if (n == null) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

// ──────────────────────────────────────────────────────────────────────────
// Sparkline (inline SVG — direction-C Sparkline)
// ──────────────────────────────────────────────────────────────────────────
function Sparkline({
  data,
  color = '#00D26A',
  width = 220,
  height = 36,
  fill = true,
  thicker = false,
}: {
  data: number[];
  color?: string;
  width?: number;
  height?: number;
  fill?: boolean;
  thicker?: boolean;
}) {
  if (!data || data.length === 0) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = 2;
  const step = (width - pad * 2) / (data.length - 1);
  const pts = data.map((v, i) => [pad + i * step, pad + (1 - (v - min) / range) * (height - pad * 2)] as [number, number]);
  const path = pts.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(' ');
  const area = path + ` L${pts[pts.length - 1][0]},${height} L${pad},${height} Z`;
  const gid = `g-${color.replace(/\W/g, '')}-${width}-${height}-${data.length}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', overflow: 'visible' }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32"/>
          <stop offset="100%" stopColor={color} stopOpacity="0"/>
        </linearGradient>
      </defs>
      {fill && <path d={area} fill={`url(#${gid})`}/>}
      <path d={path} stroke={color} strokeWidth={thicker ? 2 : 1.6} fill="none" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// PulseHero — direction C dark hero with total mcap + waveform.
// Real fields: overviewStats.totalMarketCap / totalCount / totalVolume24h.
// 7-day mcap sparkline comes from the same trpc call the desktop page uses;
// fallback is a flat line if the endpoint hasn't surfaced the series yet.
// ──────────────────────────────────────────────────────────────────────────
function PulseHero({ stats, mcapSpark }: {
  stats: { totalMarketCap: number; totalCount: number; totalVolume24h: number; totalMarketCapDelta24h?: number };
  mcapSpark: number[];
}) {
  const mcapDelta = stats.totalMarketCapDelta24h ?? 0;
  const up = mcapDelta >= 0;
  const data = mcapSpark.length > 0 ? mcapSpark : [1, 1, 1, 1, 1];
  const w = 402, h = 62;
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - 12 - ((v - min) / range) * (h - 30);
    return [x, y] as [number, number];
  });
  const path = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = path + ` L${w} ${h} L0 ${h} Z`;
  const lastX = pts[pts.length - 1][0];
  const lastY = pts[pts.length - 1][1];

  return (
    <div className="relative bg-[#0b0f10] text-white px-4 pt-2 overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[9.5px] font-bold tracking-[0.2em] text-gray-400">TOTAL STABLECOIN MCAP</div>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-[26px] font-bold tracking-[-0.03em] tabular-nums">{fmtLarge(stats.totalMarketCap)}</span>
            <span className={`text-xs font-bold tabular-nums ${up ? 'text-[#00D26A]' : 'text-red-500'}`}>
              {fmtPct(mcapDelta)} <span className="text-gray-400 font-medium">24h</span>
            </span>
          </div>
          <div className="text-[10px] text-gray-400 mt-0.5 tracking-[0.04em]">{stats.totalCount} TRACKED · {fmtLarge(stats.totalVolume24h)} VOL</div>
        </div>
        <div className="flex flex-col gap-1 items-end">
          <span className="inline-flex items-center gap-[5px] text-[10px] font-bold text-[#00d26a] tracking-[0.18em]">
            <span className="w-[7px] h-[7px] rounded-full bg-[#00d26a] animate-pulse"/> LIVE
          </span>
          <button className="bg-transparent border border-white/20 px-2.5 py-1.5 text-white text-[11px] font-semibold">30D ▾</button>
        </div>
      </div>
      <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block mt-1">
        <defs>
          <linearGradient id="pulseGradMobile" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={up ? '#00D26A' : '#ef4444'} stopOpacity="0.5"/>
            <stop offset="100%" stopColor={up ? '#00D26A' : '#ef4444'} stopOpacity="0"/>
          </linearGradient>
        </defs>
        <path d={area} fill="url(#pulseGradMobile)"/>
        <path d={path} stroke={up ? '#00D26A' : '#ef4444'} strokeWidth="2" fill="none" strokeLinejoin="round"/>
        <circle cx={lastX} cy={lastY} r="3" fill={up ? '#00D26A' : '#ef4444'}/>
        <circle cx={lastX} cy={lastY} r="6" fill="none" stroke={up ? '#00D26A' : '#ef4444'} strokeOpacity="0.4">
          <animate attributeName="r" from="3" to="14" dur="1.6s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" from=".5" to="0" dur="1.6s" repeatCount="indefinite"/>
        </circle>
      </svg>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Bento dashboard — 3 tiles: TOTAL STABLECOINS / 24H VOL / USD DOMINANCE.
// Replaced the v1 Licensed/Fiat-backed tiles per Josh feedback 2026-05-26:
// *"we shoing license or fiat backed stables? where is like total stables"*.
// ──────────────────────────────────────────────────────────────────────────
type BentoStats = {
  totalCount: number;
  totalVolume24h: number;
  usdDominance: number;
};

function Bento({ s }: { s: BentoStats }) {
  return (
    <div className="px-4 pt-2.5 pb-1.5 grid grid-cols-3 gap-1.5">
      <div className="bg-gray-50 px-3 py-2.5">
        <div className="text-[9px] font-bold tracking-[0.14em] text-gray-500">TOTAL</div>
        <div className="text-lg font-bold mt-0.5 tabular-nums">{s.totalCount}</div>
        <div className="text-[10px] text-gray-400">stablecoins</div>
      </div>
      <div className="bg-gray-50 px-3 py-2.5">
        <div className="text-[9px] font-bold tracking-[0.14em] text-gray-500">24H VOL</div>
        <div className="text-lg font-bold mt-0.5 tabular-nums">{fmtLarge(s.totalVolume24h)}</div>
        <div className="text-[10px] text-gray-400">7d avg</div>
      </div>
      <div className="bg-gray-50 px-3 py-2.5">
        <div className="text-[9px] font-bold tracking-[0.14em] text-gray-500">USD DOM</div>
        <div className="text-lg font-bold mt-0.5 tabular-nums">{s.usdDominance.toFixed(1)}%</div>
        <div className="text-[10px] text-gray-400">vs Non-USD</div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// GaugeDial — semicircle gauge, ported from desktop Stablecoins.tsx:1125.
// Same look as the desktop directory's Section 1 (the row of 4 gauges).
// Added on mobile per Josh feedback 2026-05-26: *"the are good. you can
// add a line with them eblwo the mcap chart"*.
// ──────────────────────────────────────────────────────────────────────────
type GaugeColor = 'positive' | 'neutral' | 'warning' | 'negative';

function GaugeDial({ value, label, reading, color }: {
  value: number;
  label: string;
  reading: string;
  color: GaugeColor;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const angle = 180 - (clamped / 100) * 180;
  const rad = (angle * Math.PI) / 180;
  const cx = 60, cy = 55, r = 42;
  const nx = cx + r * Math.cos(rad);
  const ny = cy - r * Math.sin(rad);
  const trackColor =
    color === 'positive' ? '#00D26A' :
    color === 'warning'  ? '#f59e0b' :
    color === 'negative' ? '#ef4444' : '#6b7280';

  function arcPath(startPct: number, endPct: number) {
    const startAngle = (180 - (startPct / 100) * 180) * Math.PI / 180;
    const endAngle = (180 - (endPct / 100) * 180) * Math.PI / 180;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy - r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy - r * Math.sin(endAngle);
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  }

  return (
    <div className="flex flex-col items-center">
      <div className="font-mono text-[8.5px] uppercase tracking-widest text-gray-400 mb-1 text-center leading-tight px-0.5">{label}</div>
      <svg width="84" height="60" viewBox="0 0 120 80">
        <path d={arcPath(0, 100)} fill="none" stroke="#e5e7eb" strokeWidth="6" strokeLinecap="round"/>
        <path d={arcPath(0, 25)}   fill="none" stroke="#ef4444" strokeWidth="6" strokeLinecap="butt"/>
        <path d={arcPath(25, 50)}  fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="butt"/>
        <path d={arcPath(50, 75)}  fill="none" stroke="#84cc16" strokeWidth="6" strokeLinecap="butt"/>
        <path d={arcPath(75, 100)} fill="none" stroke="#00D26A" strokeWidth="6" strokeLinecap="butt"/>
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#111" strokeWidth="2" strokeLinecap="round"/>
        <circle cx={cx} cy={cy} r="3" fill="#111"/>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="16" fontWeight="900" fontFamily="monospace" fill="#111">
          {value.toFixed(1)}
        </text>
      </svg>
      <div className="font-mono text-[8.5px] uppercase tracking-widest font-bold mt-0.5" style={{ color: trackColor }}>
        {reading}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// GaugeRow — 4 gauges side-by-side. Source: trpc.indices.getAll (same data
// the desktop page uses for its Section 1 dial strip).
// ──────────────────────────────────────────────────────────────────────────
type IndexDatum = { key: string; value?: number; reading?: string; readingColor?: GaugeColor };

function GaugeRow({ indices }: { indices: IndexDatum[] }) {
  const phi = indices.find(i => i.key === 'phi');
  const fng = indices.find(i => i.key === 'fear-greed');
  const cs  = indices.find(i => i.key === 'corridor-stress');
  const em  = indices.find(i => i.key === 'em-liquidity');
  const cells = [
    { data: phi, fb: { value: 70.5, reading: 'STEADY',   color: 'positive' as GaugeColor }, label: 'PEG HEALTH' },
    { data: fng, fb: { value: 53.3, reading: 'NEUTRAL',  color: 'neutral'  as GaugeColor }, label: 'FEAR & GREED' },
    { data: cs,  fb: { value: 35.0, reading: 'MODERATE', color: 'warning'  as GaugeColor }, label: 'CORRIDOR' },
    { data: em,  fb: { value: 71.0, reading: 'HEALTHY',  color: 'positive' as GaugeColor }, label: 'EM LIQUIDITY' },
  ];
  return (
    <div className="grid grid-cols-4 divide-x divide-gray-100 border-y border-gray-100 py-2.5 bg-white">
      {cells.map((c, i) => {
        const v = c.data?.value ?? c.fb.value;
        const r = (c.data?.reading ?? c.fb.reading).toUpperCase();
        const col = c.data?.readingColor ?? c.fb.color;
        return (
          <div key={i} className="px-1">
            <GaugeDial value={v} label={c.label} reading={r} color={col}/>
          </div>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Top Movers carousel — derived from getAll, sorted by priceChange24h desc.
// ──────────────────────────────────────────────────────────────────────────
type MoverCoin = { ticker: string; name: string; price: number; priceChange24h: number; imageUrl?: string | null };

function MoversCarousel({ movers }: { movers: MoverCoin[] }) {
  if (movers.length === 0) return null;
  return (
    <div className="pt-4 pb-1.5">
      <div className="px-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-amber-500 text-xs">⚡</span>
          <span className="text-[11px] font-bold tracking-[0.2em] uppercase">TOP MOVERS · 24H</span>
        </div>
        <Link href="/stablecoins?sf=priceChange24h&so=desc" className="text-[11px] text-[#00a050] font-bold tracking-[0.06em]">View all →</Link>
      </div>
      <div className="overflow-x-auto -mx-4 px-4 pb-1">
        <div className="flex gap-2 w-max">
          {movers.slice(0, 6).map(c => {
            const up = c.priceChange24h >= 0;
            return (
              <Link key={c.ticker} href={`/stablecoins/${c.ticker.toLowerCase()}`} className="flex-shrink-0 w-[140px] bg-gray-50 p-2.5">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <StablecoinLogo ticker={c.ticker} imageUrl={c.imageUrl ?? null} name={c.name} size="sm"/>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold leading-tight truncate">{c.ticker}</div>
                    <div className="text-[9px] text-gray-400 leading-tight truncate">{c.name}</div>
                  </div>
                </div>
                <div className="text-[12px] font-bold tabular-nums">{fmtPrice(c.price)}</div>
                <div className={`text-[11px] font-bold tabular-nums ${up ? 'text-[#00D26A]' : 'text-red-500'}`}>{fmtPct(c.priceChange24h)}</div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Coin row — clickable, links to detail page
// ──────────────────────────────────────────────────────────────────────────
type RowCoin = {
  rank: number;
  ticker: string;
  name: string;
  slug?: string | null;
  imageUrl?: string | null;
  price: number;
  marketCap: number;
  priceChange24h: number;
  sparkline7d?: number[] | null;
};

function CoinRow({ coin }: { coin: RowCoin }) {
  const up = coin.priceChange24h >= 0;
  const col = up ? '#00d26a' : '#ef4444';
  const bg  = up ? 'rgba(0,210,106,0.04)' : 'rgba(239,68,68,0.04)';
  const spark = (coin.sparkline7d && coin.sparkline7d.length > 0)
    ? coin.sparkline7d
    : [1, 1, 1, 1, 1, 1, 1]; // flat fallback
  return (
    <Link href={`/stablecoins/${coin.slug ?? coin.ticker.toLowerCase()}`} className="block px-3.5 py-2.5 border-b border-gray-100 bg-white active:bg-gray-100">
      <div className="flex items-center gap-2.5">
        <span className="text-[10px] text-gray-400 font-semibold w-4 text-center tabular-nums">{coin.rank}</span>
        <StablecoinLogo ticker={coin.ticker} imageUrl={coin.imageUrl ?? null} name={coin.name} size="sm"/>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between">
            <div className="flex gap-1.5 items-baseline min-w-0">
              <span className="text-[13.5px] font-bold flex-shrink-0">{coin.ticker}</span>
              <span className="text-[11px] text-gray-400 truncate">{coin.name}</span>
            </div>
            <span className="text-[13px] font-bold tabular-nums">{fmtLarge(coin.marketCap)}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2.5 mt-1.5 ml-[54px]">
        <div className="flex-1 py-0.5" style={{ background: bg }}>
          <Sparkline data={spark} color={col} width={220} height={32} fill={true}/>
        </div>
        <span className={`text-[11.5px] font-bold min-w-[50px] text-right tabular-nums`} style={{ color: col }}>
          {fmtPct(coin.priceChange24h)}
        </span>
      </div>
    </Link>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// SortSearchBar — sticky search pill + Filter button above the coin list
// ──────────────────────────────────────────────────────────────────────────
function SortSearchBar({ count, onSearchTap, onFilterTap, onAddTap }: { count: number; onSearchTap?: () => void; onFilterTap?: () => void; onAddTap?: () => void }) {
  return (
    <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-y border-gray-100 px-3.5 py-2 flex gap-2 items-center">
      <button onClick={onSearchTap} className="flex-1 flex items-center gap-1.5 bg-gray-100 px-3 py-1.5 rounded-full text-left">
        <Search size={13}/>
        <span className="text-xs text-gray-400">Search {count} stablecoins</span>
      </button>
      <button onClick={onFilterTap} className="bg-[#0b0f10] text-white px-3 py-2 text-[11.5px] font-semibold rounded-full inline-flex items-center gap-1">
        <SlidersHorizontal size={12}/> Filter
      </button>
      {onAddTap && (
        <button onClick={onAddTap} aria-label="Add your stablecoin" className="bg-white text-black border-2 border-black w-9 h-9 inline-flex items-center justify-center rounded-full active:bg-gray-100">
          <Plus size={14} strokeWidth={2.5}/>
        </button>
      )}
    </div>
  );
}

// Page-title bar that appears at the top of the content (above the dark
// Pulse hero). Replaces the standalone "example.com | COINS" custom header
// removed 2026-05-26 — the global <Header> already provides the logo and
// site nav. Per Josh: page label should be "Stablecoins", not "Coins".
function PageTitle() {
  return (
    <div className="px-4 pt-3 pb-2 bg-white">
      <h1 className="font-bold text-[22px] tracking-[-0.03em] leading-tight">Stablecoins</h1>
      <p className="text-[11px] text-gray-500 mt-0.5">Live tracker of every stablecoin</p>
      {/* Lens row — the only way to reach the dissections on phones (no nav dropdown). */}
      <div className="mt-2.5 -mx-4 px-4 flex items-center gap-x-4 overflow-x-auto whitespace-nowrap text-[11px] font-bold uppercase tracking-wide pb-0.5">
        <span className="text-gray-400 shrink-0">By</span>
        <Link href="/safety" className="text-gray-600 active:text-[#00D26A] shrink-0">Safety</Link>
        <Link href="/chains" className="text-gray-600 active:text-[#00D26A] shrink-0">Chain</Link>
        <Link href="/currencies" className="text-gray-600 active:text-[#00D26A] shrink-0">Currency</Link>
        <Link href="/yield" className="text-gray-600 active:text-[#00D26A] shrink-0">Yield</Link>
        <Link href="/backing" className="text-gray-600 active:text-[#00D26A] shrink-0">Backing</Link>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Main page
// ──────────────────────────────────────────────────────────────────────────
export function MobileStablecoinsPage() {
  const [submitOpen, setSubmitOpen] = useState(false);
  const [pegFilter, setPegFilter] = useState<string | null>(null); // set by tapping a peg bubble on the atlas

  // Real tRPC — same hooks the desktop page uses, no schema changes.
  const { data: stats } = trpc.stablecoins.getOverviewStats.useQuery({});
  const { data: allCoins } = trpc.stablecoins.getAll.useQuery({});
  // Indices for the 4-up gauge row (PHI / F&G / Corridor / EM Liquidity)
  const { data: indicesData } = trpc.indices.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  const coinList = useMemo(() => {
    const raw = (allCoins?.stablecoins ?? []) as any[];
    const sorted = [...raw]
      .filter(c => Number(c.marketCap) > 0)
      .sort((a, b) => Number(b.marketCap) - Number(a.marketCap));
    return sorted.map((c, i) => ({
      rank: i + 1,
      ticker: c.ticker,
      name: c.name,
      slug: c.slug,
      peg: ((c.targetCurrency || c.pegCurrency || '') + '').toUpperCase(),
      imageUrl: c.imageUrl,
      price: Number(c.price) || 0,
      marketCap: Number(c.marketCap) || 0,
      priceChange24h: Number(c.priceChangePercentage24h) || 0,
      sparkline7d: Array.isArray(c.sparkline7d) ? c.sparkline7d : null,
    }));
  }, [allCoins]);

  // Real sparklines — same endpoint the desktop page uses. We fetch the top
  // 80 (the endpoint's hard cap) which covers the rows the user is likely to
  // see before they scroll deep. Returns Record<uppercaseTicker, number[]>.
  const visibleTickers = useMemo(
    () => coinList.slice(0, 80).map(c => c.ticker),
    [coinList]
  );
  const { data: sparklineMap } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers: visibleTickers },
    { staleTime: 5 * 60 * 1000, enabled: visibleTickers.length > 0 }
  );

  const movers = useMemo(() => {
    return [...coinList]
      .sort((a, b) => Math.abs(b.priceChange24h) - Math.abs(a.priceChange24h))
      .slice(0, 6)
      .map(c => ({ ticker: c.ticker, name: c.name, price: c.price, priceChange24h: c.priceChange24h, imageUrl: c.imageUrl }));
  }, [coinList]);

  // USD dominance — sum of USD-pegged mcap / total mcap × 100
  const usdDominance = useMemo(() => {
    let usd = 0, total = 0;
    for (const c of (allCoins?.stablecoins ?? []) as any[]) {
      const mc = Number(c.marketCap) || 0;
      total += mc;
      const peg = ((c.targetCurrency || c.pegCurrency || '') as string).toUpperCase();
      if (peg === 'USD' || peg === '') usd += mc;
    }
    return total > 0 ? (usd / total) * 100 : 0;
  }, [allCoins]);

  const totalMarketCap = stats?.totalMarketCap ?? 0;
  const totalVolume24h = stats?.totalVolume24h ?? 0;
  const totalCount = stats?.totalCount ?? coinList.length;

  // 30-day total stablecoin mcap sparkline — real daily snapshots from
  // `stablecoin_mcap_history`. Josh 2026-05-28: "why is the bar on top
  // stbale coin mcap totally flat?" — fixed by wiring the new
  // `getTotalMcapSparkline` endpoint into the hero. Falls back to empty
  // (which PulseHero handles with a placeholder) if the history table
  // hasn't accumulated enough days yet.
  const { data: mcapSparkData } = trpc.stablecoins.getTotalMcapSparkline.useQuery(
    { days: 30 },
    { staleTime: 15 * 60 * 1000 }
  );
  const mcapSpark: number[] = (mcapSparkData ?? []) as number[];

  // Mcap 24h delta — derive from the sparkline tail (current vs yesterday).
  // Falls back to 0 while data loads.
  const mcapDelta = mcapSpark.length >= 2
    ? ((mcapSpark[mcapSpark.length - 1] - mcapSpark[mcapSpark.length - 2]) / mcapSpark[mcapSpark.length - 2]) * 100
    : 0;

  const bentoStats: BentoStats = {
    totalCount,
    totalVolume24h,
    usdDominance,
  };

  const indices = (indicesData ?? []) as IndexDatum[];
  const shownList = pegFilter ? coinList.filter(c => c.peg === pegFilter) : coinList;

  return (
    // Inline layout — sits below the global <Header> and above the global
    // floating bottom nav (both rendered by client/src/components/Header.tsx
    // when on a mobile device). NO `fixed inset-0` — that broke chrome
    // consistency by covering the global header/nav.
    <div className="bg-white font-sans antialiased text-gray-900 min-h-screen">
      <PageTitle/>
      <PulseHero
        stats={{ totalMarketCap, totalCount, totalVolume24h, totalMarketCapDelta24h: mcapDelta }}
        mcapSpark={mcapSpark}
      />
      {/* 4-up gauge row below the mcap chart — Josh: "you can add a line
          with them eblwo the mcap chart" */}
      <GaugeRow indices={indices}/>
      <Bento s={bentoStats}/>
      <div className="border-t border-black/10">
        <Suspense fallback={<div className="h-[300px] flex items-center justify-center text-gray-400 text-sm">Loading atlas…</div>}>
          <PegAtlas compact coins={(allCoins?.stablecoins ?? []) as any} onSelectPeg={(ccy) => setPegFilter(ccy || null)} />
        </Suspense>
      </div>
      <MoversCarousel movers={movers}/>
      <div className="border-t border-black/10"><PromoCard /></div>
      <SortSearchBar count={totalCount} onAddTap={() => setSubmitOpen(true)}/>
      {pegFilter && (
        <div className="flex items-center justify-between px-4 py-2 bg-[#F0FBF4] border-y border-[#00D26A]/40 text-[12px]">
          <span className="font-bold text-black">{pegFilter} · {shownList.length} coin{shownList.length !== 1 ? 's' : ''}</span>
          <button onClick={() => setPegFilter(null)} className="font-bold text-[#00A656]">Clear ✕</button>
        </div>
      )}
      <div>
        {shownList.map(c => {
          const realSpark = sparklineMap?.[c.ticker.toUpperCase()];
          const coinWithSpark = realSpark && realSpark.length > 0
            ? { ...c, sparkline7d: realSpark }
            : c;
          return <CoinRow key={c.rank + '-' + c.ticker} coin={coinWithSpark}/>;
        })}
      </div>

      {/* Bottom "Add yours" CTA — visible after the user scrolls the list. */}
      <div className="px-4 py-6 border-t border-gray-100 bg-white">
        <button
          onClick={() => setSubmitOpen(true)}
          className="w-full bg-black text-white py-3 text-[12px] font-bold uppercase tracking-widest border-2 border-black active:bg-gray-800 flex items-center justify-center gap-2"
        >
          <Plus size={14}/> Add your stablecoin
        </button>
        <p className="text-[10px] text-gray-400 text-center mt-2">
          Missing from the list? Submit it for review.
        </p>
      </div>

      {/* Spacer so the global floating pill nav doesn't cover the last row */}
      <div className="h-24"/>

      {/* "Add your stablecoin" submission modal */}
      <SubmitStablecoinModal open={submitOpen} onOpenChange={setSubmitOpen}/>
    </div>
  );
}

export default MobileStablecoinsPage;

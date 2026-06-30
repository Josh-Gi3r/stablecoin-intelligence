import { useMemo } from 'react';
import { trpc } from '@/lib/trpc';
import Header from '@/components/Header';
import { ArrowUpRight, ArrowDownRight, Minus, Clock, Activity } from 'lucide-react';
import { updateSEO } from '@/lib/seo';
import { useEffect } from 'react';
import { Link } from 'wouter';

type IssuanceMovement = {
  symbol: string;
  name: string;
  circulatingUsd: number;
  prevDayUsd: number;
  netFlow24hUsd: number;
  netFlow24hPct: number;
  direction: 'mint' | 'redeem' | 'flat';
};

// ── Formatters ─────────────────────────────────────────────────────────────────

function fmtUsd(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '+';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function fmtPct(n: number): string {
  const s = n > 0 ? '+' : '';
  return `${s}${n.toFixed(2)}%`;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ── Direction badge ─────────────────────────────────────────────────────────────

function DirectionBadge({ direction }: { direction: IssuanceMovement['direction'] }) {
  if (direction === 'mint') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-300">
        <ArrowUpRight size={10} />
        MINT
      </span>
    );
  }
  if (direction === 'redeem') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-300">
        <ArrowDownRight size={10} />
        REDEEM
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-gray-50 text-gray-500 border border-gray-200">
      <Minus size={10} />
      FLAT
    </span>
  );
}

// ── Flow bar ────────────────────────────────────────────────────────────────────

function FlowBar({ pct, direction }: { pct: number; direction: IssuanceMovement['direction'] }) {
  const abs = Math.min(Math.abs(pct), 100);
  const color =
    direction === 'mint'   ? 'bg-emerald-400' :
    direction === 'redeem' ? 'bg-red-400' :
                             'bg-gray-300';
  return (
    <div className="w-32 h-2 bg-gray-100 border border-gray-200 overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${abs}%` }} />
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────────

export default function Flow() {
  const { data, isLoading, error } = trpc.issuanceFlow.getAll.useQuery(undefined, {
    refetchInterval: 15 * 60 * 1000, // 15 min — mirrors server cache
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    updateSEO({
      title: 'Issuance Flow — Stablecoin Intelligence',
      description: 'Live stablecoin mint & redemption flow. Track net supply changes across the top fiat-backed stablecoins over the last 24 hours.',
    });
  }, []);

  const sorted = useMemo(() => {
    if (!data?.topMovements) return [];
    return [...data.topMovements].sort(
      (a, b) => Math.abs(b.netFlow24hUsd) - Math.abs(a.netFlow24hUsd)
    );
  }, [data]);

  const netPositive = (data?.netUsd ?? 0) >= 0;

  return (
    <div className="min-h-screen bg-white font-sans">
      <Header />
      <div
        className="pt-[53px]"
        style={{
          maxWidth: 'var(--page-max-width)',
          marginLeft: 'auto',
          marginRight: 'auto',
          paddingLeft: 'var(--page-gutter-mobile)',
          paddingRight: 'var(--page-gutter-mobile)',
        }}
      >
        {/* ── Breadcrumb ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 py-4 text-xs font-mono text-gray-400">
          <Link href="/stablecoins" className="hover:text-[#00D26A] transition">Directory</Link>
          <span>/</span>
          <Link href="/market" className="hover:text-[#00D26A] transition">Market</Link>
          <span>/</span>
          <span className="text-black">Issuance Flow</span>
        </div>

        {/* ── Hero ───────────────────────────────────────────────────────── */}
        <div className="mb-8 border-2 border-black bg-black text-white p-6 sm:p-10 shadow-[4px_4px_0px_0px_rgba(0,210,106,1)]">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Activity size={14} className="text-[#00D26A]" />
                <span className="font-mono text-xs uppercase tracking-widest text-[#00D26A]">Live · 24h window</span>
              </div>
              <h1 className="font-mono text-3xl sm:text-4xl font-black uppercase tracking-tight">
                Issuance Flow
              </h1>
              <p className="text-gray-400 mt-2 text-sm max-w-md">
                Net supply change per fiat-backed stablecoin in the last 24 hours.
                Minting signals new demand; redemption signals outflows.
              </p>
            </div>
            {data && (
              <div className="text-right">
                <div className="font-mono text-xs uppercase text-gray-500 mb-1">Net 24h</div>
                <div className={`font-mono text-3xl font-black ${netPositive ? 'text-emerald-400' : 'text-red-400'}`}>
                  {fmtUsd(data.netUsd)}
                </div>
                <div className="font-mono text-xs text-gray-500 mt-1">
                  ↑{fmtUsd(data.aggregateMintedUsd).replace('+', '')} minted
                  &nbsp;·&nbsp;
                  ↓{fmtUsd(data.aggregateRedeemedUsd).replace('+', '')} redeemed
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Aggregate stat tiles ───────────────────────────────────────── */}
        {data && (
          <div className="mb-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Minted 24h',   value: fmtUsd(data.aggregateMintedUsd),   color: 'text-emerald-600' },
              { label: 'Redeemed 24h', value: fmtUsd(-data.aggregateRedeemedUsd), color: 'text-red-600' },
              { label: 'Net flow',     value: fmtUsd(data.netUsd),                color: netPositive ? 'text-emerald-600' : 'text-red-600' },
              { label: 'Universe',     value: `${data.universeSize} assets`,       color: 'text-black' },
            ].map(tile => (
              <div key={tile.label} className="border-2 border-black p-4 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                <div className="font-mono text-[10px] uppercase tracking-widest text-gray-500 mb-1">{tile.label}</div>
                <div className={`font-mono text-xl font-bold ${tile.color}`}>{tile.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── Loading / error states ─────────────────────────────────────── */}
        {isLoading && (
          <div className="border-2 border-black p-12 text-center">
            <p className="font-mono text-sm text-gray-400 animate-pulse">Fetching issuance data…</p>
          </div>
        )}

        {error && (
          <div className="border-2 border-red-500 p-8 text-center">
            <p className="font-mono text-sm text-red-600">Failed to load issuance data. Please try again.</p>
          </div>
        )}

        {/* ── Movement table ─────────────────────────────────────────────── */}
        {sorted.length > 0 && (
          <div className="mb-10">
            <h2 className="font-mono text-lg font-bold uppercase mb-4 flex items-center gap-2">
              Top movements
              <span className="text-xs font-normal text-gray-400 normal-case">sorted by absolute 24h flow</span>
            </h2>

            {/* Desktop table */}
            <div className="hidden sm:block border-2 border-black overflow-hidden shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <table className="w-full font-mono text-sm">
                <thead>
                  <tr className="border-b-2 border-black bg-black text-white">
                    <th className="px-4 py-2.5 text-left text-[10px] uppercase tracking-widest font-bold">Asset</th>
                    <th className="px-4 py-2.5 text-center text-[10px] uppercase tracking-widest font-bold">Direction</th>
                    <th className="px-4 py-2.5 text-right text-[10px] uppercase tracking-widest font-bold">Net 24h</th>
                    <th className="px-4 py-2.5 text-right text-[10px] uppercase tracking-widest font-bold">Change</th>
                    <th className="px-4 py-2.5 text-right text-[10px] uppercase tracking-widest font-bold">Supply</th>
                    <th className="px-4 py-2.5 text-center text-[10px] uppercase tracking-widest font-bold">Flow</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((m, i) => (
                    <tr
                      key={m.symbol}
                      className={`border-b border-gray-100 hover:bg-gray-50 transition ${
                        i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div>
                          <Link
                            href={`/stablecoins/${m.symbol.toLowerCase()}`}
                            className="font-bold hover:text-[#00D26A] transition"
                          >
                            {m.symbol}
                          </Link>
                          <div className="text-[10px] text-gray-400 truncate max-w-[140px]">{m.name}</div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <DirectionBadge direction={m.direction} />
                      </td>
                      <td className={`px-4 py-3 text-right font-bold ${
                        m.direction === 'mint' ? 'text-emerald-600' :
                        m.direction === 'redeem' ? 'text-red-600' : 'text-gray-500'
                      }`}>
                        {fmtUsd(m.netFlow24hUsd)}
                      </td>
                      <td className={`px-4 py-3 text-right ${
                        m.netFlow24hPct > 0 ? 'text-emerald-600' :
                        m.netFlow24hPct < 0 ? 'text-red-600' : 'text-gray-400'
                      }`}>
                        {fmtPct(m.netFlow24hPct)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">
                        {fmtUsd(m.circulatingUsd).replace('+', '')}
                      </td>
                      <td className="px-4 py-3 flex justify-center items-center">
                        <FlowBar pct={Math.abs(m.netFlow24hPct)} direction={m.direction} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="sm:hidden space-y-3">
              {sorted.map(m => (
                <div key={m.symbol} className="border-2 border-black p-4 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <Link
                        href={`/stablecoins/${m.symbol.toLowerCase()}`}
                        className="font-mono font-bold text-base hover:text-[#00D26A]"
                      >
                        {m.symbol}
                      </Link>
                      <div className="text-xs text-gray-400 truncate">{m.name}</div>
                    </div>
                    <DirectionBadge direction={m.direction} />
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className={`font-mono font-bold ${
                      m.direction === 'mint' ? 'text-emerald-600' :
                      m.direction === 'redeem' ? 'text-red-600' : 'text-gray-500'
                    }`}>
                      {fmtUsd(m.netFlow24hUsd)}
                    </span>
                    <span className={`font-mono text-sm ${
                      m.netFlow24hPct > 0 ? 'text-emerald-600' : m.netFlow24hPct < 0 ? 'text-red-600' : 'text-gray-400'
                    }`}>
                      {fmtPct(m.netFlow24hPct)}
                    </span>
                    <FlowBar pct={Math.abs(m.netFlow24hPct)} direction={m.direction} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Footer ─────────────────────────────────────────────────────── */}
        {data && (
          <div className="mb-8 flex items-center gap-2 text-xs font-mono text-gray-400">
            <Clock size={11} />
            <span>Updated {relativeTime(data.updatedAt)}</span>
            <span>·</span>
            <span>Source: DefiLlama · refreshes every 15 min</span>
          </div>
        )}
      </div>
    </div>
  );
}

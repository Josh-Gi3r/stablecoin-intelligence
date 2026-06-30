/**
 * Reserves leaderboard — ranks stablecoins by reserve transparency tier.
 *
 * Live data from trpc.stablecoins.reservesLeaderboard which already does the
 * sort server-side. This tile is the visual proof that Stablecoin Intelligence is different
 * from competitors: it surfaces the coins whose backing you can actually
 * verify, with the verification cadence visible at a glance.
 */

import { Link } from 'wouter';
import { ShieldCheck, ChevronRight } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { RESERVE_CONFIDENCE_META, type ReserveConfidence } from '@shared/reserves';

function fmtUsd(n: number | null): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6)  return `$${(n / 1e6).toFixed(2)}M`;
  return `$${(n / 1e3).toFixed(1)}K`;
}

export function ReservesLeaderboard() {
  const { data } = trpc.stablecoins.reservesLeaderboard.useQuery(
    { limit: 8 },
    { staleTime: 30 * 60 * 1000, refetchOnWindowFocus: false },
  );

  // Hide entirely until data arrives — no skeleton clutter on first paint.
  // Hide also when empty (e.g. fresh deploy before any reserve sync ran).
  if (!data || data.length === 0) return null;

  return (
    <section className="py-12 border-t border-black">
      <div
        style={{
          maxWidth: 'var(--page-max-width)',
          marginLeft: 'auto',
          marginRight: 'auto',
          paddingLeft: 'var(--page-gutter-mobile)',
          paddingRight: 'var(--page-gutter-mobile)',
        }}
      >
        <div className="mb-6 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span className="text-xs font-bold uppercase tracking-widest text-gray-700">Reserves Leaderboard</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Ranked by <span className="text-emerald-600">verification</span>
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Top coins where the backing is independently verifiable. Live on-chain reads beat
              quarterly attestations beat self-reported dashboards.
            </p>
          </div>
        </div>

        <div className="overflow-hidden border-2 border-black bg-white">
          <table className="w-full">
            <thead className="border-b-2 border-black bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-gray-600">Rank</th>
                <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-gray-600">Stablecoin</th>
                <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-gray-600">Verification</th>
                <th className="hidden md:table-cell px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-gray-600">Attestor</th>
                <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-widest text-gray-600">Market Cap</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => {
                const meta = RESERVE_CONFIDENCE_META[(row.confidence as ReserveConfidence) ?? 'unknown'];
                return (
                  <tr key={row.ticker} className="border-t border-gray-200 hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-sm text-gray-500">#{i + 1}</td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/stablecoins/${row.ticker.toLowerCase()}`}
                        className="flex items-center gap-3 group"
                      >
                        {row.image ? (
                          <img
                            src={row.image}
                            alt={row.ticker}
                            className="h-7 w-7 rounded-full border border-black"
                            loading="lazy"
                          />
                        ) : (
                          <span className="h-7 w-7 rounded-full bg-gray-200 border border-black" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-sm group-hover:text-emerald-600 transition-colors">{row.ticker}</div>
                          <div className="text-xs text-gray-500 truncate max-w-[180px]">{row.name}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${meta.badgeClass}`}
                        title={meta.description}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-sm text-gray-700">
                      {row.attestor ?? <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-sm font-semibold">
                      {fmtUsd(row.marketCap)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <Link
          href="/stablecoins"
          className="mt-4 inline-flex items-center gap-1 text-sm font-bold uppercase tracking-wide hover:text-emerald-600 transition"
        >
          See all stablecoins <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

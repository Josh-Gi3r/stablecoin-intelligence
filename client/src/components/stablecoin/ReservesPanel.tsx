/**
 * Reserves Live Pulse — hero panel on the stablecoin detail page.
 *
 * Visual structure (top → bottom):
 *   1. Title row: "Reserves" + colour-coded trust badge
 *   2. 100% horizontal stacked bar, one block per asset category
 *   3. Legend rows (label + percentage) ordered descending
 *   4. Plain-English summary paragraph
 *   5. Source footer: "Updated {date} · Attestor · Source link"
 *
 * Data: trpc.stablecoins.getReserves. When the snapshot is null (we have no
 * fetcher for this issuer yet) the panel renders a neutral "no live data"
 * state with the trust badge set to 'unknown'.
 */

import { ExternalLink } from 'lucide-react';
import {
  RESERVE_CATEGORY_META,
  RESERVE_CONFIDENCE_META,
  type ReserveAssetCategory,
  type ReserveSnapshot,
} from '@shared/reserves';

type Props = {
  ticker: string;
  snapshot: ReserveSnapshot | null;
  reservesSyncedAt: string | null;
  // Full list of tickers our reserves sync covers. The panel uses it to
  // render an honest "we cover N other issuers" message instead of a
  // hardcoded list that contradicted itself for any coin in the list.
  coverageTickers?: string[] | null;
};

// Formats an ISO date as "12 May 2026". Honest about staleness.
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// Render a USD figure compactly: $1.23B, $456M, $789K.
function fmtUsd(n: number | null): string | null {
  if (n == null || !Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6)  return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3)  return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(0)}`;
}

// Sort composition entries by descending percentage so the stacked bar reads
// left-to-right by importance.
function orderedComposition(
  composition: Partial<Record<ReserveAssetCategory, number>>,
): Array<{ category: ReserveAssetCategory; pct: number }> {
  return (Object.entries(composition) as Array<[ReserveAssetCategory, number | undefined]>)
    .map(([category, pct]) => ({ category, pct: pct ?? 0 }))
    .filter(e => e.pct > 0)
    .sort((a, b) => b.pct - a.pct);
}

export function ReservesPanel({ ticker, snapshot, reservesSyncedAt, coverageTickers }: Props) {
  // No-data state. We still render the panel so the layout stays consistent
  // across stablecoins, but with neutral copy and the 'unknown' badge.
  if (!snapshot) {
    const meta = RESERVE_CONFIDENCE_META.unknown;
    const tickerUpper = ticker.toUpperCase();
    const upstreamCovers = (coverageTickers ?? []).map((t) => t.toUpperCase());
    const isCoveredButEmpty = upstreamCovers.includes(tickerUpper);
    const others = upstreamCovers.filter((t) => t !== tickerUpper);
    return (
      <div className="mb-8 border-2 border-black bg-white p-6 sm:p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-mono text-2xl font-bold uppercase">Reserves</h2>
          <span
            className={`inline-block border-2 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ${meta.badgeClass}`}
            title={meta.description}
          >
            {meta.label}
          </span>
        </div>
        {isCoveredButEmpty ? (
          <p className="font-mono text-sm text-gray-600">
            Stablecoin Intelligence tracks live reserve composition for {ticker}, but the latest snapshot
            isn't loaded yet on this deployment. The daily reserves job will populate it
            on the next run.
          </p>
        ) : (
          <p className="font-mono text-sm text-gray-600">
            No live reserve snapshot is available for {ticker} yet.
            {others.length > 0 && (
              <>
                {' '}
                Stablecoin Intelligence currently tracks live composition for {others.length} other issuers
                ({others.slice(0, 6).join(', ')}{others.length > 6 ? ', …' : ''}). Coverage for
                additional issuers is rolling out.
              </>
            )}
          </p>
        )}
      </div>
    );
  }

  const meta = RESERVE_CONFIDENCE_META[snapshot.confidence];
  const ordered = orderedComposition(snapshot.composition);
  const totalUsdStr = fmtUsd(snapshot.totalUsd);

  // The bar uses inline % widths so it adapts perfectly to whatever the
  // categories sum to (which is normally ~100 but can be ~99.97 with rounding).
  const barTotal = ordered.reduce((s, e) => s + e.pct, 0) || 100;

  return (
    <div className="mb-8 border-2 border-black bg-white p-6 sm:p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      {/* ── Header row ─────────────────────────────────────────────────── */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-2xl font-bold uppercase">Reserves</h2>
        <span
          className={`inline-block border-2 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ${meta.badgeClass}`}
          title={meta.description}
        >
          {meta.label}
        </span>
      </div>

      {/* ── Total reserves headline ────────────────────────────────────── */}
      {totalUsdStr && (
        <div className="mb-4">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">
            Total Backing
          </div>
          <div className="font-mono text-3xl font-bold">{totalUsdStr}</div>
        </div>
      )}

      {/* ── Stacked composition bar ────────────────────────────────────── */}
      <div className="mb-3 flex h-8 w-full overflow-hidden border-2 border-black">
        {ordered.map(({ category, pct }) => {
          const widthPct = (pct / barTotal) * 100;
          return (
            <div
              key={category}
              className={`${RESERVE_CATEGORY_META[category].color} h-full transition-all`}
              style={{ width: `${widthPct}%` }}
              title={`${RESERVE_CATEGORY_META[category].label}: ${pct.toFixed(2)}%`}
            />
          );
        })}
      </div>

      {/* ── Legend ─────────────────────────────────────────────────────── */}
      <div className="mb-5 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {ordered.map(({ category, pct }) => (
          <div key={category} className="flex items-center justify-between gap-3 font-mono text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`${RESERVE_CATEGORY_META[category].color} inline-block h-3 w-3 flex-shrink-0 border border-black`}
              />
              <span className="truncate">{RESERVE_CATEGORY_META[category].label}</span>
            </div>
            <span className="font-semibold">{pct.toFixed(pct < 1 ? 2 : 1)}%</span>
          </div>
        ))}
      </div>

      {/* ── Plain-English summary ──────────────────────────────────────── */}
      {snapshot.summary && (
        <p className="mb-5 border-l-2 border-black pl-3 font-mono text-sm text-gray-700">
          {snapshot.summary}
        </p>
      )}

      {/* ── Custodians (optional) ──────────────────────────────────────── */}
      {snapshot.custodians && snapshot.custodians.length > 0 && (
        <div className="mb-5">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">
            Custodians
          </div>
          <div className="flex flex-wrap gap-2">
            {snapshot.custodians.map((c, i) => (
              <span
                key={`${c.name}-${i}`}
                className="border border-black bg-gray-50 px-2 py-1 font-mono text-xs"
                title={c.jurisdiction ?? undefined}
              >
                {c.name}
                {c.percentOfReserves != null && ` · ${c.percentOfReserves.toFixed(1)}%`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── Source footer ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-300 pt-3 font-mono text-xs text-gray-600">
        <div>
          <span className="text-gray-500">As of </span>
          <span className="font-semibold text-black">{fmtDate(snapshot.asOf)}</span>
          {snapshot.attestor && (
            <>
              <span className="text-gray-500"> · Attested by </span>
              <span className="font-semibold text-black">{snapshot.attestor}</span>
            </>
          )}
          {reservesSyncedAt && (
            <>
              <span className="text-gray-500"> · Synced </span>
              <span className="text-black">{fmtDate(reservesSyncedAt)}</span>
            </>
          )}
        </div>
        <a
          href={snapshot.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline hover:no-underline"
        >
          Source <ExternalLink size={12} />
        </a>
      </div>
    </div>
  );
}

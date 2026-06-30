/**
 * DramaStrip — replaces the hand-authored drama cards from Phase 0.
 *
 * Reads `trpc.drama.getCurrent` which returns up to 3 cards computed by the
 * daily news pipeline (NewsAPI + CryptoPanic + drama scoring). Each card
 * links out to the real source URL.
 *
 * Degraded states:
 *   - tRPC query failed entirely      → component renders nothing (silent)
 *   - 0 cards in DB                   → "No drama today" placeholder card
 *   - <3 cards (sources thin)         → render what we have, don't pad
 */

import { Clock, ExternalLink, Flame } from 'lucide-react';
import { trpc } from '@/lib/trpc';

function formatAge(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const hours = Math.floor(ms / 3600_000);
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(ms / 60_000));
    return `${mins}m ago`;
  }
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function DramaStrip() {
  const { data } = trpc.drama.getCurrent.useQuery(undefined, {
    staleTime: 30 * 60 * 1000, // 30min — server refreshes daily, no point hammering
    refetchOnWindowFocus: false,
  });

  // Hide the section entirely if we have no data — better than rendering a
  // dead box. The next daily run will fill it.
  if (!data) return null;

  const computedAge = formatAge(data.computedAt);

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
              <Flame className="h-4 w-4 text-orange-600" />
              <span className="text-xs font-bold uppercase tracking-widest text-gray-700">Stablecoin Drama</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              What&apos;s <span className="text-orange-600">noisy</span>
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Top stablecoin storylines scored from live news feeds. Refreshed daily at 02:00 UTC.
            </p>
          </div>
          {computedAge && (
            <span className="hidden flex-shrink-0 items-center gap-1 text-xs text-gray-500 sm:flex">
              <Clock className="h-3.5 w-3.5" />
              {computedAge}
            </span>
          )}
        </div>

        {data.cards.length === 0 ? (
          <div className="border-2 border-black bg-white p-8 text-center">
            <p className="font-mono text-sm uppercase tracking-wider text-gray-600">
              No drama in the last 24h — the news cycle is quiet.
            </p>
            <p className="mt-2 text-xs text-gray-500">
              The pipeline runs daily at 02:00 UTC. If you&apos;re seeing this for more than 36h, the
              upstream news APIs are likely degraded.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {data.cards.map(card => (
              <a
                key={card.id}
                href={card.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group block border-2 border-black bg-white p-5 shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 border border-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
                    #{card.rank}
                  </span>
                  {card.sourceName && (
                    <span className="truncate text-[11px] uppercase tracking-wider text-gray-500">
                      {card.sourceName}
                    </span>
                  )}
                </div>
                <h3 className="mb-2 text-base font-bold leading-tight group-hover:text-orange-600 transition-colors">
                  {card.headline}
                </h3>
                <p className="mb-3 line-clamp-3 text-sm leading-relaxed text-gray-700">
                  {card.summary}
                </p>
                <div className="flex items-center justify-between text-[11px] text-gray-500">
                  <span>{formatAge(card.publishedAt)}</span>
                  <span className="inline-flex items-center gap-1 group-hover:text-orange-600">
                    Read <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

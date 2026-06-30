import { trpc } from '@/lib/trpc';

interface BreakingNewsTickerProps {
  /** Tailwind top offset class, e.g. "top-[85px]" */
  topClass?: string;
}

/**
 * Shared breaking news ticker — used on every page so speed and content
 * are always identical regardless of where it appears.
 * Emits a 32px spacer div after itself so fixed positioning never overlaps content.
 */
export function BreakingNewsTicker({ topClass = 'top-[83px]' }: BreakingNewsTickerProps) {
  const { data: articles = [] } = trpc.articles.getList.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  // Use only the 10 most recent articles so the ticker doesn't have hundreds of items
  const recentTitles = articles.slice(0, 10).map((a) => a.title);

  if (recentTitles.length === 0) return null;

  // Duplicate 2× so the loop is seamless
  const items = [...recentTitles, ...recentTitles];

  return (
    <>
      <div
        className={`breaking-ticker-wrap fixed ${topClass} left-0 right-0 z-40 bg-black text-white overflow-hidden border-b border-black`}
      >
        <div className="breaking-ticker">
          {items.map((title, i) => (
            <span key={i} className="breaking-ticker-item">
              <span className="px-2 py-0.5 bg-red-600 text-white font-bold text-[10px] leading-none inline-flex items-center mr-3">
                BREAKING
              </span>
              <span className="text-white text-xs leading-none">{title}</span>
            </span>
          ))}
        </div>
        <style>{`
          .breaking-ticker-wrap { padding-left: 100%; box-sizing: content-box; height: 32px; }
          .breaking-ticker { display: inline-block; white-space: nowrap; padding-right: 100%; box-sizing: content-box; animation: breaking-ticker-anim 120s linear infinite; will-change: transform; height: 100%; line-height: 32px; }
          .breaking-ticker-item { display: inline-block; padding: 0 24px; white-space: nowrap; }
          .breaking-ticker:hover { animation-play-state: paused; }
          @keyframes breaking-ticker-anim { 0% { transform: translate3d(0,0,0); visibility: visible; } 100% { transform: translate3d(-100%,0,0); } }
          @media (prefers-reduced-motion: reduce) { .breaking-ticker { animation: none; } }
        `}</style>
      </div>
      {/* Spacer — prevents the fixed bar from sitting on top of page content */}
      <div style={{ height: '32px' }} aria-hidden="true" />
    </>
  );
}

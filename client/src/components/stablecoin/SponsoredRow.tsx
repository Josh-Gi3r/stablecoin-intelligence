import { ArrowRight } from 'lucide-react';
import { adClickHref } from '@shared/ads';

/**
 * Stablecoins table sponsored row.
 *
 * Inserted mid-table by Stablecoins.tsx. Click → /r/stablecoins-table-banner.
 *
 * Layout note: when the Stablecoins table is in horizontal-scroll mode (wide
 * column set), the table row is wider than the viewport. We use
 * `position: sticky; left: 0` on the inner content so the headline + CTA stay
 * visible regardless of the user's horizontal scroll position.
 */

const CLICK_HREF = adClickHref('stablecoins-table-banner');

function BannerInner() {
  return (
    <a
      href={CLICK_HREF}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="group relative block w-full overflow-hidden bg-black text-white border-2 border-black transition-transform hover:translate-y-[-1px]"
      aria-label="Sponsored: Send stablecoins anywhere, instantly."
      data-ad-slot="stablecoins-table-banner"
    >
      {/* Emerald glow strip along the left edge */}
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#00D26A] shadow-[0_0_24px_4px_rgba(0,210,106,0.4)]" />

      {/* Subtle scanline texture */}
      <div
        className="absolute inset-0 opacity-[0.08] pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(45deg, rgba(0,210,106,0.6) 0, rgba(0,210,106,0.6) 1px, transparent 1px, transparent 8px)',
        }}
        aria-hidden="true"
      />

      <div className="relative flex items-center gap-3 sm:gap-5 px-4 sm:px-6 py-3 sm:py-4">
        {/* Sponsored eyebrow + mark */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          <span className="hidden sm:inline-block text-[9px] font-bold uppercase tracking-widest text-white/40">
            Sponsored
          </span>
          <div className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center bg-[#00D26A] text-black font-bold text-lg border border-black">
            S
          </div>
        </div>

        {/* Headline + sub */}
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-widest text-[#00D26A] mb-0.5">
            Sponsored
          </div>
          <div className="text-sm sm:text-base font-bold leading-tight">
            Send stablecoins anywhere, instantly.
          </div>
          <div className="hidden md:block text-[11px] text-white/60 mt-0.5">
            Fast, low-cost stablecoin transfers across borders.
          </div>
        </div>

        {/* CTA */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 bg-[#00D26A] text-black px-3 sm:px-4 py-2 text-[10px] sm:text-xs font-bold uppercase tracking-wider border border-[#00D26A] group-hover:bg-white group-hover:border-white transition-colors">
            Learn more
            <ArrowRight className="w-3 h-3 sm:w-4 sm:h-4 transition-transform group-hover:translate-x-0.5" />
          </span>
          <ArrowRight className="sm:hidden w-4 h-4 text-[#00D26A]" />
        </div>
      </div>
    </a>
  );
}

export function SponsoredTableRow({ colSpan }: { colSpan: number }) {
  // Sticky-left technique: the td spans the full table width, but the inner
  // wrapper sticks to the left edge of the scroll container. As the user
  // scrolls the table horizontally, the banner content stays anchored to
  // the visible viewport so the headline + CTA are always reachable.
  return (
    <tr>
      <td colSpan={colSpan} className="p-0">
        <div
          className="sticky left-0"
          style={{ width: 'min(100%, calc(100vw - 2rem))' }}
        >
          <BannerInner />
        </div>
      </td>
    </tr>
  );
}

export function SponsoredCard() {
  return <BannerInner />;
}

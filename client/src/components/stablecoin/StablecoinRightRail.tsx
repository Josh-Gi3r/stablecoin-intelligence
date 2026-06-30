import { Link } from 'wouter';
import { TrendingUp, TrendingDown, AlertTriangle, Sparkles } from 'lucide-react';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { adClickHref } from '@shared/ads';

export type RailCoin = {
  id: string;
  name: string;
  ticker: string;
  slug: string;
  imageUrl: string | null;
  price: number;
  priceChangePercentage24h: number;
  marketCap: number;
  createdAt?: string | Date | null;
  targetCurrency?: string | null;
};

function pegFor(c: RailCoin): number {
  return c.targetCurrency === 'USD' || !c.targetCurrency ? 1.0 : 1.0;
}

function fmtPct(n: number): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function MiniList({
  title,
  Icon,
  coins,
  formatRight,
  emptyHint,
}: {
  title: string;
  Icon: typeof TrendingUp;
  coins: RailCoin[];
  formatRight: (c: RailCoin) => { value: string; tone?: 'up' | 'down' | 'warn' };
  emptyHint?: string;
}) {
  if (coins.length === 0) {
    if (!emptyHint) return null;
    return (
      <div className="border-2 border-black bg-white overflow-hidden">
        <div className="px-3 py-2 border-b border-black/10 bg-gray-50">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-gray-700">{title}</div>
        </div>
        <p className="text-[11px] text-gray-500 leading-snug px-3 py-2">{emptyHint}</p>
      </div>
    );
  }
  return (
    <div className="border-2 border-black bg-white overflow-hidden">
      <div className="px-3 py-2 border-b border-black/10 bg-gray-50">
        <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-gray-700">
          {title}
        </div>
      </div>
      <ul className="divide-y divide-gray-100">
        {coins.map((c) => {
          const right = formatRight(c);
          const tone =
            right.tone === 'up'   ? 'text-[#00D26A]' :
            right.tone === 'down' ? 'text-red-500'    :
            right.tone === 'warn' ? 'text-amber-600'  : 'text-gray-700';
          return (
            <li key={c.id}>
              <Link
                href={`/stablecoins/${c.slug || c.ticker.toLowerCase()}`}
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 transition"
              >
                <StablecoinLogo
                  imageUrl={c.imageUrl}
                  name={c.name}
                  ticker={c.ticker}
                  size="sm"
                />
                <span className="font-mono text-xs font-bold truncate flex-1">{c.ticker}</span>
                <span className={`font-mono text-[11px] font-bold tabular-nums ${tone}`}>{right.value}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StablecoinRightRail({ coins }: { coins: RailCoin[] }) {
  // No mcap floor: low-mcap coins (VNDC-class) are exactly where the most
  // dramatic 24h moves live, and the Home Pulse strip already surfaces them.
  // Filter only on price-change presence + finite numeric values.
  const gainers = [...coins]
    .filter((c) => Number.isFinite(c.priceChangePercentage24h) && c.priceChangePercentage24h > 0)
    .sort((a, b) => b.priceChangePercentage24h - a.priceChangePercentage24h)
    .slice(0, 3);

  const losers = [...coins]
    .filter((c) => Number.isFinite(c.priceChangePercentage24h) && c.priceChangePercentage24h < 0)
    .sort((a, b) => a.priceChangePercentage24h - b.priceChangePercentage24h)
    .slice(0, 3);

  const depegRisks = [...coins]
    .filter((c) => c.targetCurrency === 'USD' && c.price > 0)
    .map((c) => ({ c, bps: Math.abs(c.price - pegFor(c)) * 10_000 }))
    .filter((x) => x.bps > 20)
    .sort((a, b) => b.bps - a.bps)
    .slice(0, 5)
    .map((x) => x.c);

  const newListings = [...coins]
    .filter((c) => c.createdAt)
    .sort((a, b) => new Date(b.createdAt as any).getTime() - new Date(a.createdAt as any).getTime())
    .slice(0, 5);

  return (
    <aside className="space-y-2.5 sticky top-[65px] self-start">
      <MiniList
        title="↗ TOP GAINERS (24H)"
        Icon={TrendingUp}
        coins={gainers}
        emptyHint="Markets steady — no movers"
        formatRight={(c) => ({ value: fmtPct(c.priceChangePercentage24h), tone: 'up' })}
      />
      <MiniList
        title="↘ TOP LOSERS (24H)"
        Icon={TrendingDown}
        coins={losers}
        emptyHint="No losers in the last 24h"
        formatRight={(c) => ({ value: fmtPct(c.priceChangePercentage24h), tone: 'down' })}
      />
      <MiniList
        title="⚠ TOP DEPEG RISKS"
        Icon={AlertTriangle}
        coins={depegRisks}
        emptyHint="All pegs within 20 bps"
        formatRight={(c) => ({
          value: `${(Math.abs(c.price - pegFor(c)) * 10_000).toFixed(0)} bps`,
          tone: 'warn',
        })}
      />
      <MiniList
        title="✦ NEW LISTINGS"
        Icon={Sparkles}
        coins={newListings}
        formatRight={(c) => ({
          value: c.createdAt
            ? new Date(c.createdAt as any).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
            : '—',
        })}
      />
      {/* Sponsored slot — AMEX Platinum creative. Image lives at
          /ads/amex-platinum/01-platinum-card.jpg in client/public.
          Click → /r/stablecoins-right-rail → AMEX Platinum URL. */}
      <a
        href={adClickHref('stablecoins-right-rail')}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="block border-2 border-black bg-white overflow-hidden hover:translate-y-[-1px] hover:shadow-[3px_3px_0_0_rgba(0,0,0,1)] transition-transform"
        aria-label="Sponsored: American Express Platinum"
        data-ad-slot="stablecoins-right-rail"
      >
        <div className="flex items-center justify-between px-2.5 py-1 bg-black text-white">
          <span className="text-[9px] font-bold uppercase tracking-widest">Sponsored</span>
          <span className="text-[9px] font-bold uppercase tracking-widest opacity-70">AMEX</span>
        </div>
        <div className="relative aspect-[5/6] w-full bg-gradient-to-br from-neutral-900 via-neutral-800 to-neutral-900 overflow-hidden">
          <img
            src="/ads/amex-platinum/01-platinum-card.jpg"
            alt="There's nothing like Platinum — 5X points on flights and prepaid hotels"
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
            onError={(e) => {
              const t = e.currentTarget;
              t.style.display = 'none';
              const parent = t.parentElement;
              if (parent && !parent.querySelector('.ad-fallback')) {
                const ph = document.createElement('div');
                ph.className =
                  'ad-fallback absolute inset-0 flex flex-col items-center justify-center text-white text-center p-4 gap-2';
                const label = document.createElement('div');
                label.className =
                  'text-[10px] font-mono uppercase tracking-widest text-white/40';
                label.textContent = 'Drop image at';
                const path = document.createElement('div');
                path.className =
                  'text-[10px] font-mono break-all text-white/70';
                path.textContent =
                  'client/public/ads/amex-platinum/01-platinum-card.jpg';
                ph.appendChild(label);
                ph.appendChild(path);
                parent.appendChild(ph);
              }
            }}
          />
        </div>
      </a>
    </aside>
  );
}

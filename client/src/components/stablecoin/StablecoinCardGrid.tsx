import { Link } from "wouter";
import { Star } from "lucide-react";
import { StablecoinLogo } from "@/components/StablecoinLogo";

export type CardCoin = {
  id: string;
  name: string;
  ticker: string;
  slug: string;
  imageUrl: string | null;
  price: number;
  marketCap: number;
  priceChangePercentage24h: number;
  backingType: string | null;
};

export type YieldInfo = {
  bestApy: number;
  medianApy?: number;
  poolCount: number;
  topPool: { project: string; chain: string; tvlUsd: number } | null;
} | undefined;

function fmtPrice(n: number): string {
  if (!isFinite(n) || n === 0) return "—";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

function fmtLarge(n: number): string {
  if (!isFinite(n) || n === 0) return "—";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(n: number): string {
  if (!isFinite(n)) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

/**
 * Mobile-first list (CoinGecko / CoinMarketCap style). Single tight row per
 * coin. Right column shows MARKET CAP as the primary number (a stablecoin
 * price is approximately $1.00 — not useful), with the 24h% underneath
 * coloured green/red. Price is only shown when it deviates meaningfully
 * from peg (>50 bps). Visible only on `<sm`.
 */
function MobileRow({
  coin,
  watched,
  onToggleWatchlist,
  rank,
}: {
  coin: CardCoin;
  watched: boolean;
  onToggleWatchlist: (id: string) => void;
  rank: number;
}) {
  const delta = coin.priceChangePercentage24h ?? 0;
  const positive = delta >= 0;
  // Show price only when it's meaningfully off $1.00 (>50 bps).
  const offPeg = Math.abs((coin.price ?? 1) - 1) > 0.005;
  return (
    <div className="flex items-center gap-3 px-3 py-3 border-b border-gray-200 active:bg-gray-50">
      <button
        onClick={() => onToggleWatchlist(coin.id)}
        className="p-1 -m-1 flex-shrink-0"
        aria-label={watched ? `Remove ${coin.ticker} from watchlist` : `Watch ${coin.ticker}`}
      >
        <Star
          className={`h-4 w-4 ${watched ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`}
        />
      </button>
      <span className="text-xs font-mono text-gray-400 w-5 text-right flex-shrink-0">
        {rank}
      </span>
      <Link
        href={`/stablecoins/${coin.slug || coin.ticker?.toLowerCase()}`}
        className="flex items-center gap-3 flex-1 min-w-0"
      >
        <StablecoinLogo
          imageUrl={coin.imageUrl}
          name={coin.name}
          ticker={coin.ticker}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm leading-tight truncate">{coin.name}</div>
          <div className="font-mono text-[11px] text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
            <span>{coin.ticker}</span>
            {offPeg && (
              <span className="normal-case tracking-normal text-amber-600 font-semibold">
                {fmtPrice(coin.price)}
              </span>
            )}
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="font-mono text-sm font-semibold tabular-nums">
            {fmtLarge(coin.marketCap)}
          </div>
          <div
            className={`font-mono text-xs tabular-nums ${
              positive ? "text-emerald-600" : "text-red-600"
            }`}
          >
            {fmtPct(delta)}
          </div>
        </div>
      </Link>
    </div>
  );
}

/**
 * Desktop card (sm+). Brutalist border + shadow, more data points.
 */
function DesktopCard({
  coin,
  watched,
  yieldInfo,
  onToggleWatchlist,
}: {
  coin: CardCoin;
  watched: boolean;
  yieldInfo: YieldInfo;
  onToggleWatchlist: (id: string) => void;
}) {
  const delta = coin.priceChangePercentage24h ?? 0;
  const apy = yieldInfo?.medianApy ?? yieldInfo?.bestApy ?? 0;
  return (
    <div className="relative border-2 border-black bg-white p-4 shadow-[3px_3px_0_0_rgba(0,0,0,1)]">
      <button
        onClick={() => onToggleWatchlist(coin.id)}
        className="absolute top-2 right-2 p-1.5 hover:bg-gray-100 transition"
        aria-label={watched ? `Remove ${coin.ticker}` : `Watch ${coin.ticker}`}
      >
        <Star
          className={`h-4 w-4 ${watched ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`}
        />
      </button>
      <Link href={`/stablecoins/${coin.slug || coin.ticker?.toLowerCase()}`} className="block">
        <div className="flex items-center gap-3 mb-3">
          <StablecoinLogo imageUrl={coin.imageUrl} name={coin.name} ticker={coin.ticker} size="md" />
          <div className="min-w-0 flex-1 pr-6">
            <div className="font-bold text-base leading-tight truncate">{coin.name}</div>
            <div className="font-mono text-xs text-gray-500 uppercase">{coin.ticker}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Price</div>
            <div className="font-mono">{fmtPrice(coin.price)}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Mcap</div>
            <div className="font-mono">{fmtLarge(coin.marketCap)}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">24h</div>
            <div className={`font-mono ${delta >= 0 ? "text-emerald-600" : "text-red-600"}`}>
              {fmtPct(delta)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Yield</div>
            <div
              className="font-mono text-emerald-600"
              title={yieldInfo?.topPool ? `${yieldInfo.topPool.project} on ${yieldInfo.topPool.chain}` : undefined}
            >
              {yieldInfo && apy > 0 ? `${apy.toFixed(2)}%` : "—"}
            </div>
          </div>
        </div>
        {coin.backingType && (
          <div className="mt-3 inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-gray-100 border border-black">
            {coin.backingType}
          </div>
        )}
      </Link>
    </div>
  );
}

export function StablecoinCardGrid({
  coins,
  yieldsByTicker,
  watchlistHas,
  onToggleWatchlist,
}: {
  coins: CardCoin[];
  yieldsByTicker: Record<string, YieldInfo>;
  watchlistHas: (id: string) => boolean;
  onToggleWatchlist: (id: string) => void;
}) {
  if (coins.length === 0) {
    return (
      <div className="border-2 border-black bg-white p-8 text-center">
        <p className="font-mono text-sm text-gray-600 uppercase tracking-wider">
          No stablecoins match these filters
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile list (CoinGecko-style compact rows). Hidden on sm+. */}
      <div className="sm:hidden border border-gray-200 bg-white -mx-4 sm:mx-0">
        <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
            Stablecoin
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
            Mcap / 24h
          </span>
        </div>
        {coins.map((c, idx) => (
          <MobileRow
            key={c.id}
            coin={c}
            rank={idx + 1}
            watched={watchlistHas(c.id)}
            onToggleWatchlist={onToggleWatchlist}
          />
        ))}
      </div>

      {/* Desktop card grid (sm+). */}
      <div className="hidden sm:grid grid-cols-2 lg:grid-cols-3 gap-3">
        {coins.map((c) => (
          <DesktopCard
            key={c.id}
            coin={c}
            watched={watchlistHas(c.id)}
            yieldInfo={yieldsByTicker[c.ticker?.toUpperCase()]}
            onToggleWatchlist={onToggleWatchlist}
          />
        ))}
      </div>
    </>
  );
}

import { trpc } from "@/lib/trpc";
import { keepPreviousData } from "@tanstack/react-query";

// Placeholder coins shown while real data loads — prevents layout shift and DOM swap
const PLACEHOLDER_COINS = [
  { symbol: 'USDT', current_price: 1.0000, price_change_percentage_24h: 0.01 },
  { symbol: 'USDC', current_price: 1.0000, price_change_percentage_24h: 0.00 },
  { symbol: 'FDUSD',current_price: 1.0000, price_change_percentage_24h: 0.00 },
  { symbol: 'PYUSD',current_price: 1.0000, price_change_percentage_24h: 0.00 },
  { symbol: 'EURC', current_price: 1.0800, price_change_percentage_24h: 0.02 },
  { symbol: 'TUSD', current_price: 1.0000, price_change_percentage_24h: 0.00 },
  { symbol: 'GUSD', current_price: 1.0000, price_change_percentage_24h: 0.00 },
  { symbol: 'USDP', current_price: 1.0000, price_change_percentage_24h: 0.00 },
];

/**
 * aboveHeader=true  → dark bar fixed at top:0, z-60, pushes header to top:28px
 * aboveHeader=false → light bar fixed at top:53px, z-40 (default, used on other pages)
 */
export function StablecoinTicker({ aboveHeader = false }: { aboveHeader?: boolean } = {}) {
  const { data: allCoins } = trpc.stablecoins.getPrices.useQuery(undefined, {
    placeholderData: keepPreviousData,
  });

  const coins = allCoins && allCoins.length > 0
    ? allCoins
        .filter(coin =>
          coin.current_price !== null &&
          coin.current_price !== undefined &&
          !isNaN(coin.current_price) &&
          coin.market_cap !== null &&
          coin.market_cap !== undefined &&
          !isNaN(coin.market_cap)
        )
        .sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0))
        .slice(0, 20)
    : PLACEHOLDER_COINS;

  // Duplicate 2x for seamless loop
  const displayCoins = [...coins, ...coins];

  const isDark = aboveHeader;

  return (
    <>
      <div
        className="fixed left-0 right-0 overflow-hidden price-ticker-bar"
        style={{
          top: aboveHeader ? 0 : '53px',
          zIndex: aboveHeader ? 60 : 40,
          background: isDark ? '#111111' : '#f9fafb',
          borderBottom: isDark ? '1px solid #2a2a2a' : '1px solid #e5e7eb',
        }}
      >
        <div className="price-ticker">
          {displayCoins.map((coin, index) => (
            <span key={`${coin.symbol}-${index}`} className="price-ticker-item">
              <span
                className="font-semibold price-ticker-symbol"
                style={{ color: isDark ? '#e5e7eb' : '#111827' }}
              >
                {coin.symbol}
              </span>
              <span
                className="ml-2 price-ticker-price"
                style={{ color: isDark ? '#9ca3af' : '#374151' }}
              >
                {coin.current_price?.toFixed(4) ?? '0.0000'}
              </span>
              <span
                className="font-medium ml-1 price-ticker-change"
                style={{
                  color: (coin.price_change_percentage_24h || 0) >= 0
                    ? (isDark ? '#00D26A' : '#16a34a')
                    : (isDark ? '#ef4444' : '#dc2626'),
                }}
              >
                {(coin.price_change_percentage_24h || 0) >= 0 ? '+' : ''}
                {(coin.price_change_percentage_24h || 0).toFixed(2)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Spacer — only needed when not in aboveHeader mode (other pages) */}
      {!aboveHeader && <div className="price-ticker-spacer" aria-hidden="true" />}

      <style>{`
        .price-ticker-bar {
          height: 28px;
        }
        .price-ticker-spacer {
          height: 28px;
        }
        @media (min-width: 640px) {
          .price-ticker-bar { height: 30px; }
          .price-ticker-spacer { height: 30px; }
        }
        .price-ticker {
          display: inline-flex;
          white-space: nowrap;
          height: 100%;
          line-height: 28px;
          animation: price-ticker-scroll 120s linear infinite;
          will-change: transform;
        }
        @media (min-width: 640px) {
          .price-ticker { line-height: 30px; animation-duration: 80s; }
        }
        .price-ticker-item {
          display: inline-block;
          padding: 0 18px;
          white-space: nowrap;
        }
        @media (min-width: 640px) {
          .price-ticker-item { padding: 0 24px; }
        }
        .price-ticker-symbol { font-size: 11px; font-family: monospace; }
        .price-ticker-price  { font-size: 11px; font-family: monospace; }
        .price-ticker-change { font-size: 11px; font-family: monospace; }
        @media (min-width: 640px) {
          .price-ticker-symbol { font-size: 12px; }
          .price-ticker-price  { font-size: 12px; }
          .price-ticker-change { font-size: 12px; }
        }
        .price-ticker:hover {
          animation-play-state: paused;
        }
        @keyframes price-ticker-scroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .price-ticker { animation: none; }
        }
      `}</style>
    </>
  );
}

import { Link } from 'wouter';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { trpc } from '@/lib/trpc';

export type MiniChartCoin = {
  id: string;
  name: string;
  ticker: string;
  slug: string;
  imageUrl: string | null;
  price: number;
  priceChangePercentage24h: number;
};

function Spark({ values, positive, loading }: { values: number[]; positive: boolean; loading: boolean }) {
  if (!values.length) {
    return (
      <div className={`h-12 sm:h-14 w-full ${loading ? 'bg-gray-100 animate-pulse' : 'bg-gray-50'}`} />
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / range) * 100}`)
    .join(' ');
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-12 sm:h-14 w-full">
      <polyline
        points={points}
        fill="none"
        stroke={positive ? '#00D26A' : '#DC2626'}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function StablecoinMiniChartsGrid({ coins }: { coins: MiniChartCoin[] }) {
  const tickers = coins.map((c) => c.ticker.toUpperCase()).slice(0, 60);
  const { data: spark, isLoading: sparkLoading } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers },
    { enabled: tickers.length > 0, staleTime: 5 * 60 * 1000 },
  );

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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {coins.map((c) => {
        const delta = c.priceChangePercentage24h ?? 0;
        const positive = delta >= 0;
        const series = spark?.[c.ticker.toUpperCase()] ?? [];
        return (
          <Link
            key={c.id}
            href={`/stablecoins/${c.slug || c.ticker.toLowerCase()}`}
            className="block border-2 border-black bg-white p-3 hover:shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition"
          >
            <div className="flex items-center gap-2 mb-2">
              <StablecoinLogo
                imageUrl={c.imageUrl}
                name={c.name}
                ticker={c.ticker}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm leading-tight truncate">{c.ticker}</div>
                <div className="font-mono text-[10px] text-gray-500 truncate">{c.name}</div>
              </div>
              <div
                className={`font-mono text-[11px] font-bold ${
                  positive ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {positive ? '+' : ''}
                {delta.toFixed(2)}%
              </div>
            </div>
            <Spark values={series} positive={positive} loading={sparkLoading} />
            <div className="mt-1 font-mono text-xs tabular-nums">
              ${c.price.toFixed(4)}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

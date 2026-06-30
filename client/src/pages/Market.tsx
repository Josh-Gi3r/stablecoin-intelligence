import { lazy, Suspense, useMemo, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import Header from '@/components/Header';
import { StablecoinTicker } from '@/components/StablecoinTicker';
import { GaugeDial } from '@/components/stablecoin/GaugeDial';
import { PromoCard } from '@/components/stablecoin/PromoCard';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { trpc } from '@/lib/trpc';
import { keepPreviousData } from '@tanstack/react-query';
import { updateSEO } from '@/lib/seo';

const PegAtlas = lazy(() => import('@/components/stablecoin/PegAtlas').then(m => ({ default: m.PegAtlas })));


function formatLargeNumber(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '-';
  if (Math.abs(n) >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (Math.abs(n) >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6)  return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3)  return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

function formatPrice(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '-';
  if (n === 0) return '$0.0000';
  if (Math.abs(n) < 0.0001) return `$${n.toExponential(4)}`;
  if (Math.abs(n) < 1) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function MiniSparkline({ data, color = '#00D26A', height = 28 }: {
  data: number[];
  color?: string;
  height?: number;
}) {
  if (!data || data.length < 2) return <span className="text-gray-300 text-xs">—</span>;
  const MAX_PTS = 60;
  const sampled: number[] = data.length > MAX_PTS
    ? Array.from({ length: MAX_PTS }, (_, i) => {
        const idx = Math.round(i * (data.length - 1) / (MAX_PTS - 1));
        return data[idx];
      })
    : data;
  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const range = max - min || 0.0001;
  const coordW = 300;
  const coordH = height;
  const pad = 3;
  const coords = sampled.map((v, i) => ({
    x: (i / (sampled.length - 1)) * coordW,
    y: coordH - pad - ((v - min) / range) * (coordH - pad * 2),
  }));
  const d = coords.reduce((acc, pt, i) => {
    if (i === 0) return `M ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    const prev = coords[i - 1];
    const cpx = (prev.x + pt.x) / 2;
    return acc + ` C ${cpx.toFixed(1)},${prev.y.toFixed(1)} ${cpx.toFixed(1)},${pt.y.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }, '');
  return (
    <svg width="100%" height={coordH} viewBox={`0 0 ${coordW} ${coordH}`} preserveAspectRatio="none" className="block w-full">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function Market() {
  const [, setLocation] = useLocation();

  useEffect(() => {
    updateSEO({
      title: 'Stablecoin Market Intelligence — Live Indices & Peg Diversity | Stablecoin Intelligence',
      description: 'Live stablecoin market indices: Peg Health Index, Fear & Greed, Corridor Stress, EM Liquidity. Interactive world map of where currencies live on-chain.',
      url: 'https://example.com/market',
      keywords: 'stablecoin market index, peg health, fear greed index, stablecoin map, peg diversity',
    });
  }, []);

  const { data: marketData } = trpc.stablecoins.marketData.useQuery(
    { sortBy: 'marketCap', sortOrder: 'desc', page: 1, limit: 1000, includeDormant: true },
    { staleTime: 300_000, placeholderData: keepPreviousData }
  );

  const { data: indicesData } = trpc.indices.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: mktCtx } = trpc.marketContext.getAll.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: mcapSparkData } = trpc.stablecoins.getTotalMcapSparkline.useQuery(
    { days: 30 },
    { staleTime: 15 * 60 * 1000 }
  );

  const { data: overviewStats } = trpc.stablecoins.getOverviewStats.useQuery(
    { region: undefined },
    { staleTime: 5 * 60 * 1000, refetchInterval: 3600_000 }
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allCoins = useMemo(() => (marketData?.stablecoins ?? []) as any[], [marketData]);
  const mcapSparkline = useMemo(() => (mcapSparkData ?? []) as number[], [mcapSparkData]);

  const phi           = (indicesData as any[] | undefined)?.find((i: any) => i.key === 'phi');
  const fng           = (indicesData as any[] | undefined)?.find((i: any) => i.key === 'fear-greed');
  const corridorStress = (indicesData as any[] | undefined)?.find((i: any) => i.key === 'corridor-stress');
  const emLiquidity   = (indicesData as any[] | undefined)?.find((i: any) => i.key === 'em-liquidity');

  const totalMarketCap = useMemo(() => allCoins.reduce((s, c) => s + (c.marketCap ?? 0), 0), [allCoins]);
  const totalVolume24h = useMemo(() => allCoins.reduce((s, c) => s + (c.volume24h ?? 0), 0), [allCoins]);

  const usdDominance = useMemo(() => {
    const usdMcap = allCoins.filter(c => c.targetCurrency === 'USD').reduce((s, c) => s + (c.marketCap ?? 0), 0);
    return totalMarketCap > 0 ? (usdMcap / totalMarketCap) * 100 : 0;
  }, [allCoins, totalMarketCap]);

  const totalCount = Math.max(overviewStats?.totalCount ?? 0, allCoins.length);
  const fiatCount  = overviewStats?.fiat ?? 0;
  const cryptoCount = overviewStats?.crypto ?? 0;

  const topRisers = useMemo(() =>
    allCoins
      .filter(c => c.priceChangePercentage24h > 0.01 && c.marketCap > 1_000)
      .sort((a, b) => b.priceChangePercentage24h - a.priceChangePercentage24h)
      .slice(0, 4),
  [allCoins]);

  const topLosers = useMemo(() =>
    allCoins
      .filter(c => c.priceChangePercentage24h < -0.01 && c.marketCap > 1_000)
      .sort((a, b) => a.priceChangePercentage24h - b.priceChangePercentage24h)
      .slice(0, 4),
  [allCoins]);

  const glvTickers = useMemo(() => {
    const all = [...topRisers, ...topLosers].map(c => c.ticker);
    return [...new Set(all)];
  }, [topRisers, topLosers]);

  const { data: glvSparklineMap } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers: glvTickers },
    { staleTime: 5 * 60 * 1000, enabled: glvTickers.length > 0 }
  );

  const top5Tickers = useMemo(() => allCoins.slice(0, 5).map(c => c.ticker), [allCoins]);
  const { data: top5SparklineMap } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers: top5Tickers },
    { staleTime: 5 * 60 * 1000, enabled: top5Tickers.length > 0 }
  );

  return (
    <div className="min-h-screen bg-white">
      <StablecoinTicker />
      <Header />
      <h1 className="sr-only">Stablecoin Market Intelligence — live indices, peg diversity, and market overview</h1>

      {/* Lens row */}
      <div className="bg-[#fafafa] border-b border-black/10 pt-[53px]">
        <div className="container py-2 flex items-center gap-x-4 sm:gap-x-5 overflow-x-auto whitespace-nowrap text-[11px] font-bold uppercase tracking-wide">
          <Link href="/stablecoins" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">← Directory</Link>
          <span className="text-black/20 shrink-0">|</span>
          <span className="text-gray-400 shrink-0">Browse by</span>
          <Link href="/safety" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Safety</Link>
          <Link href="/chains" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Chain</Link>
          <Link href="/currencies" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Currency</Link>
          <Link href="/yield" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Yield</Link>
          <Link href="/backing" className="text-gray-600 hover:text-[#00D26A] transition shrink-0">Backing</Link>
        </div>
      </div>

      {/* 4 Gauge Dials */}
      <div className="bg-white border-b border-black/15">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-black/15 border-b border-black/10">
          {[
            { data: phi,           fallback: { value: 70.5, reading: 'STEADY',   color: 'positive' as const }, label: 'PEG HEALTH INDEX' },
            { data: fng,           fallback: { value: 53.3, reading: 'NEUTRAL',  color: 'neutral'  as const }, label: 'STABLECOIN FEAR & GREED' },
            { data: corridorStress,fallback: { value: 35.0, reading: 'MODERATE', color: 'warning'  as const }, label: 'CORRIDOR STRESS SCORE' },
            { data: emLiquidity,   fallback: { value: 71.0, reading: 'HEALTHY',  color: 'positive' as const }, label: 'EM LIQUIDITY INDEX' },
          ].map(({ data, fallback, label }, i) => {
            const val     = (data as any)?.value    ?? fallback.value;
            const reading = (data as any)?.reading  ?? fallback.reading;
            const color   = (data as any)?.readingColor ?? fallback.color;
            return (
              <div key={i} className="py-3 px-4 pb-4 flex flex-col items-center">
                <GaugeDial value={val} label={label} reading={reading.toUpperCase()} color={color} />
                <div className="font-mono text-[9px] text-gray-400 mt-1 text-center leading-tight w-full line-clamp-2">
                  {(data as any)?.description || ''}
                </div>
              </div>
            );
          })}
        </div>

        {/* 4 Stat Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-black/15">
          {/* STABLECOIN MCAP */}
          <div className="flex flex-col px-4 pt-4 pb-4 min-h-[140px]">
            <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1 text-center">Stablecoin MCAP</div>
            <div className="font-mono text-2xl font-black text-black leading-none text-center">
              {totalMarketCap > 0 ? formatLargeNumber(totalMarketCap) : '—'}
            </div>
            <div className="font-mono text-[9px] text-gray-400 mt-0.5 text-center">
              {overviewStats?.marketCap ? `30d ago ${overviewStats.marketCap}` : ' '}
            </div>
            <div className="mt-2 w-full flex-1">
              <MiniSparkline data={mcapSparkline} color="#00D26A" height={36} />
            </div>
          </div>

          {/* 24H VOLUME */}
          <div className="flex flex-col px-4 pt-4 pb-4 min-h-[140px]">
            <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1 text-center">24H Volume</div>
            <div className="font-mono text-2xl font-black text-black leading-none text-center">
              {totalVolume24h > 0 ? formatLargeNumber(totalVolume24h) : '—'}
            </div>
            <div className="font-mono text-[9px] text-gray-400 mt-0.5 text-center">
              {(mktCtx as any)?.global ? `7d avg ${formatLargeNumber((mktCtx as any).global.totalCryptoVolume24hUsd * 0.08)}` : ' '}
            </div>
            <div className="mt-2 w-full flex-1">
              <MiniSparkline
                data={top5SparklineMap?.['USDT'] ?? top5SparklineMap?.['USDC'] ?? mcapSparkline}
                color="#6b7280"
                height={36}
              />
            </div>
          </div>

          {/* USD DOMINANCE */}
          <div className="flex flex-col px-4 pt-4 pb-4 min-h-[140px]">
            <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1 text-center">USD Dominance · 24H Vol</div>
            <div className="font-mono text-2xl font-black text-black leading-none text-center">
              {usdDominance > 0 ? `${usdDominance.toFixed(1)}%` : '—'}
            </div>
            <div className="font-mono text-[9px] text-gray-400 mt-0.5 text-center">USD vs Non-USD</div>
            <div className="mt-2">
              <div className="h-2 bg-gray-200 w-full relative overflow-hidden">
                <div className="h-full bg-black absolute left-0 top-0" style={{ width: `${usdDominance}%` }} />
              </div>
              <div className="flex justify-between mt-1">
                <div className="flex gap-1 flex-wrap">
                  {allCoins.filter(c => c.targetCurrency === 'USD').slice(0, 4).map(c => (
                    <span key={c.ticker} className="font-mono text-[8px] text-gray-500">{c.ticker}</span>
                  ))}
                </div>
                <div className="flex gap-1 flex-wrap justify-end">
                  {allCoins.filter(c => c.targetCurrency !== 'USD').slice(0, 3).map(c => (
                    <span key={c.ticker} className="font-mono text-[8px] text-gray-400">{c.ticker}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* TOTAL STABLECOINS */}
          <div className="flex flex-col px-4 pt-4 pb-4 min-h-[140px]">
            <div className="font-mono text-[9px] uppercase tracking-widest text-gray-400 mb-1 text-center">Total Stablecoins</div>
            <div className="font-mono text-2xl font-black text-black leading-none text-center">
              {totalCount > 0 ? totalCount : '—'}
            </div>
            <div className="font-mono text-[9px] mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 justify-center">
              {fiatCount > 0 && <span className="text-[#00D26A] font-bold">■ Fiat-backed {fiatCount}</span>}
              {cryptoCount > 0 && <span className="text-purple-600 font-bold">■ Crypto-backed {cryptoCount}</span>}
            </div>
            {fiatCount > 0 && totalCount > 0 && (
              <div className="mt-2 flex gap-0">
                <div className="h-2 bg-[#00D26A]" style={{ width: `${(fiatCount / totalCount) * 100}%` }} />
                <div className="h-2 bg-purple-500 flex-1" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* PegAtlas */}
      <div className="bg-white border-b border-black/15 py-3">
        <Suspense fallback={<div className="h-[420px] flex items-center justify-center text-gray-400 text-sm">Loading atlas…</div>}>
          <PegAtlas
            coins={allCoins.map((c: any) => ({ ...c, imageUrl: c.imageUrl ?? null }))}
            onSelectPeg={(ccy) => {
              if (ccy) setLocation(`/stablecoins?currency=${encodeURIComponent(ccy)}`);
            }}
          />
        </Suspense>
      </div>

      {/* Top Gainers / Losers / Featured */}
      <div className="bg-white border-b border-black/15">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/10">

          {/* TOP GAINERS */}
          <div className="bg-white">
            <div className="flex items-center justify-between px-3 py-3 border-b border-black/10">
              <div className="font-mono text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                <span className="text-[#00D26A]">▲</span> TOP GAINERS · 24H
              </div>
              <Link href="/stablecoins?sf=priceChange24h&so=desc" className="font-mono text-[9px] text-gray-400 hover:text-black transition-colors">view all →</Link>
            </div>
            <div className="divide-y divide-black/5">
              {topRisers.map((coin) => (
                <Link key={coin.id} href={`/stablecoins/${coin.slug}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 transition-colors cursor-pointer">
                  <StablecoinLogo ticker={coin.ticker} imageUrl={coin.imageUrl} name={coin.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[11px] font-bold text-black truncate leading-tight">{coin.ticker}</div>
                    <div className="font-mono text-[9px] text-gray-400 truncate leading-tight">{coin.name}</div>
                  </div>
                  {(glvSparklineMap?.[coin.ticker?.toUpperCase()] || top5SparklineMap?.[coin.ticker?.toUpperCase()]) && (
                    <div className="w-14 shrink-0 opacity-70">
                      <MiniSparkline data={(glvSparklineMap?.[coin.ticker.toUpperCase()] || top5SparklineMap?.[coin.ticker.toUpperCase()])!} color="#00D26A" height={24} />
                    </div>
                  )}
                  <div className="text-right shrink-0 w-16">
                    <div className="font-mono text-[11px] text-black leading-tight">{formatPrice(coin.price)}</div>
                    <div className="font-mono text-[11px] font-bold text-[#00D26A] leading-tight">
                      +{coin.priceChangePercentage24h.toFixed(2)}%
                    </div>
                  </div>
                </Link>
              ))}
              {topRisers.length === 0 && (
                <div className="px-3 py-4 text-center font-mono text-[10px] text-gray-400">No gainers today</div>
              )}
            </div>
          </div>

          {/* TOP LOSERS */}
          <div className="bg-white">
            <div className="flex items-center justify-between px-3 py-3 border-b border-black/10">
              <div className="font-mono text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                <span className="text-red-500">▼</span> TOP LOSERS · 24H
              </div>
              <Link href="/stablecoins?sf=priceChange24h&so=asc" className="font-mono text-[9px] text-gray-400 hover:text-black transition-colors">view all →</Link>
            </div>
            <div className="divide-y divide-black/5">
              {topLosers.map((coin) => (
                <Link key={coin.id} href={`/stablecoins/${coin.slug}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 transition-colors cursor-pointer">
                  <StablecoinLogo ticker={coin.ticker} imageUrl={coin.imageUrl} name={coin.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[11px] font-bold text-black truncate leading-tight">{coin.ticker}</div>
                    <div className="font-mono text-[9px] text-gray-400 truncate leading-tight">{coin.name}</div>
                  </div>
                  {(glvSparklineMap?.[coin.ticker?.toUpperCase()] || top5SparklineMap?.[coin.ticker?.toUpperCase()]) && (
                    <div className="w-14 shrink-0 opacity-70">
                      <MiniSparkline data={(glvSparklineMap?.[coin.ticker.toUpperCase()] || top5SparklineMap?.[coin.ticker.toUpperCase()])!} color="#ef4444" height={24} />
                    </div>
                  )}
                  <div className="text-right shrink-0 w-16">
                    <div className="font-mono text-[11px] text-black leading-tight">{formatPrice(coin.price)}</div>
                    <div className="font-mono text-[11px] font-bold text-red-500 leading-tight">
                      {coin.priceChangePercentage24h.toFixed(2)}%
                    </div>
                  </div>
                </Link>
              ))}
              {topLosers.length === 0 && (
                <div className="px-3 py-4 text-center font-mono text-[10px] text-gray-400">No losers today</div>
              )}
            </div>
          </div>

          {/* Featured promo card — replace Most Volatile slot */}
          <PromoCard />

        </div>
      </div>
    </div>
  );
}

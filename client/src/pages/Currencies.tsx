import { useEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { Globe, ArrowRight } from 'lucide-react';
import { currencyMeta } from '@shared/currency-meta';

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export default function Currencies() {
  const { data, isLoading } = trpc.stablecoins.byCurrency.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    updateSEO({
      title: 'Stablecoins by Currency — The Multi-Currency World | Stablecoin Intelligence',
      description:
        'Stablecoins are not just dollars. Explore stablecoins pegged to the euro, pound, yen, franc, real, lira and more — ranked by how many coins track each currency.',
      url: 'https://example.com/currencies',
    });
  }, []);

  const currencies = data?.currencies ?? [];
  const nonUsdCoins = currencies.filter((c) => c.currency !== 'USD').reduce((s, c) => s + c.count, 0);

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <Globe className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">By currency</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            Stablecoins aren’t just <span className="text-[#00D26A]">dollars</span>
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-8">
            {data ? <span className="font-bold text-gray-900">{nonUsdCoins.toLocaleString()}</span> : '…'} stablecoins are pegged to
            something other than the US dollar — across{' '}
            <span className="font-bold text-gray-900">{data ? data.totalCurrencies.toLocaleString() : '…'}</span> currencies, from
            the euro and pound to the real, lira and rand. Tap a currency for its full directory.
          </p>

          {isLoading || !data ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-28 bg-gray-100 animate-pulse" />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {currencies.map((c) => {
                const m = currencyMeta(c.currency);
                return (
                  <Link key={c.currency} href={`/currencies/${c.currency}`}>
                    <div className="group border border-black p-4 hover:shadow-[5px_5px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer h-full flex flex-col">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl leading-none flex-shrink-0">{m.flag}</span>
                          <span className="font-bold group-hover:text-[#00D26A] transition">{c.currency}</span>
                          <span className="text-xs text-gray-400 truncate hidden sm:inline">{m.name}</span>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#00D26A] transition flex-shrink-0" />
                      </div>
                      <div className="flex items-baseline gap-3 mb-3">
                        <div>
                          <span className="text-2xl font-bold tracking-tight">{c.count}</span>
                          <span className="text-[10px] text-gray-400 uppercase tracking-wide ml-1">coins</span>
                        </div>
                        <div className="text-xs text-gray-500 font-mono">{fmtUsd(c.totalMarketCap)}</div>
                      </div>
                      <div className="flex items-center gap-1 mt-auto">
                        {c.topCoins.map((coin) => (
                          <StablecoinLogo key={coin.ticker} imageUrl={coin.imageUrl} name={coin.ticker} ticker={coin.ticker} size="sm" />
                        ))}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-black/10 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-gray-600">
            <Link href="/chains" className="hover:text-[#00D26A] transition">Explore by chain →</Link>
            <Link href="/yield" className="hover:text-[#00D26A] transition">Explore by yield →</Link>
          </div>
        </div>
      </main>
    </>
  );
}

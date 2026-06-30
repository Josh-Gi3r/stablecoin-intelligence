import { useEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { Wallet, ArrowRight } from 'lucide-react';
import { BACKING_META, BACKING_SLUG, type BackingType } from '@shared/backing-meta';

const RISK_DOT: Record<string, string> = {
  low: 'bg-[#00D26A]', moderate: 'bg-[#5BB318]', elevated: 'bg-[#F5A524]', high: 'bg-[#E5484D]',
};

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export default function Backing() {
  const { data, isLoading } = trpc.stablecoins.byBacking.useQuery(undefined, { staleTime: 5 * 60 * 1000 });

  useEffect(() => {
    updateSEO({
      title: 'What Backs Stablecoins? — Fiat, T-bills, Crypto, Algorithmic | Stablecoin Intelligence',
      description:
        'What actually backs the stablecoin economy: fiat reserves, tokenized T-bills, crypto collateral, synthetic and algorithmic models — each tiered by risk, with market share.',
      url: 'https://example.com/backing',
    });
  }, []);

  const types = data?.types ?? [];

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">By backing</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            What actually <span className="text-[#00D26A]">backs</span> them?
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-8">
            A stablecoin is only as good as what stands behind the peg. Here’s the whole economy by backing model —
            from cash and T-bills to crypto collateral, synthetics and pure algorithms — each tiered by how much
            trust the model itself requires.
          </p>

          {isLoading || !data ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-36 bg-gray-100 animate-pulse" />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {types.map((t) => {
                const meta = BACKING_META[t.type as BackingType];
                return (
                  <Link key={t.type} href={`/backing/${BACKING_SLUG[t.type as BackingType]}`}>
                    <div className="group border border-black p-5 hover:shadow-[5px_5px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer h-full flex flex-col">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 flex-shrink-0 ${RISK_DOT[meta?.risk ?? 'moderate']}`} />
                          <span className="font-bold group-hover:text-[#00D26A] transition truncate">{t.type}</span>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#00D26A] transition flex-shrink-0" />
                      </div>
                      <div className="flex items-baseline gap-3 mb-2">
                        <div>
                          <span className="text-2xl font-bold tracking-tight">{t.count}</span>
                          <span className="text-[10px] text-gray-400 uppercase tracking-wide ml-1">coins</span>
                        </div>
                        <div className="text-xs text-gray-500 font-mono">{fmtUsd(t.totalMarketCap)}</div>
                      </div>
                      <p className="text-xs text-gray-500 leading-snug mb-3 flex-1">{meta?.blurb}</p>
                      <div className="flex items-center gap-1 mt-auto">
                        {t.topCoins.map((coin) => (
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
            <Link href="/currencies" className="hover:text-[#00D26A] transition">Explore by currency →</Link>
            <Link href="/yield" className="hover:text-[#00D26A] transition">Explore by yield →</Link>
          </div>
        </div>
      </main>
    </>
  );
}

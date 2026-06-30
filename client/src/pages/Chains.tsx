import { useEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { Layers, ArrowRight } from 'lucide-react';

// Stablecoin-native / 2024–2025 chains worth flagging as new.
const NEW_CHAINS = new Set([
  'Tempo', 'Plasma', 'Monad', 'Berachain', 'HyperEVM', 'Hyperliquid', 'Sonic',
  'Ink', 'Katana', 'Codex', 'Plume', 'Fogo', 'MegaETH', 'Unichain',
]);

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export default function Chains() {
  const { data, isLoading } = trpc.stablecoins.byChain.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    updateSEO({
      title: 'Stablecoins by Chain — The Ecosystem Across 200+ Networks | Stablecoin Intelligence',
      description:
        'Where the world’s stablecoins actually live: every chain ranked by how many stablecoins it hosts, from Ethereum to the new stablecoin-native L1s like Tempo and Plasma.',
      url: 'https://example.com/chains',
    });
  }, []);

  const chains = data?.chains ?? [];

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">By chain</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            Where stablecoins <span className="text-[#00D26A]">live</span>
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-8">
            The stablecoin economy spans{' '}
            <span className="font-bold text-gray-900">{data ? data.totalChains.toLocaleString() : '…'}</span>{' '}
            chains — from Ethereum to the new stablecoin-native L1s. Ranked by how many stablecoins each
            hosts. Tap a chain for its full directory.
          </p>

          {isLoading || !data ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-28 bg-gray-100 animate-pulse" />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {chains.map((ch, i) => (
                <Link key={ch.chain} href={`/chains/${encodeURIComponent(ch.chain)}`}>
                  <div className="group border border-black p-4 hover:shadow-[5px_5px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer h-full flex flex-col">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-gray-300 font-mono text-xs">{i + 1}</span>
                        <span className="font-bold truncate group-hover:text-[#00D26A] transition">{ch.chain}</span>
                        {NEW_CHAINS.has(ch.chain) && (
                          <span className="text-[8px] font-bold uppercase tracking-wider bg-[#00D26A] text-black px-1.5 py-0.5 flex-shrink-0">New</span>
                        )}
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#00D26A] transition flex-shrink-0" />
                    </div>
                    <div className="flex items-baseline gap-3 mb-3">
                      <div>
                        <span className="text-2xl font-bold tracking-tight">{ch.count}</span>
                        <span className="text-[10px] text-gray-400 uppercase tracking-wide ml-1">coins</span>
                      </div>
                      <div className="text-xs text-gray-500 font-mono">
                        {fmtUsd(ch.mcapAccessible)} <span className="text-gray-300">accessible</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mt-auto">
                      {ch.topCoins.map((c) => (
                        <StablecoinLogo key={c.ticker} imageUrl={c.imageUrl} name={c.ticker} ticker={c.ticker} size="sm" />
                      ))}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-black/10 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-gray-600">
            <Link href="/currencies" className="hover:text-[#00D26A] transition">Explore by currency →</Link>
            <Link href="/yield" className="hover:text-[#00D26A] transition">Explore by yield →</Link>
          </div>

          <p className="text-[11px] text-gray-400 mt-6 max-w-3xl leading-relaxed">
            Coin counts are exact. "Accessible" market cap sums the full market cap of every stablecoin
            deployed on a chain — a multi-chain asset (like USDC) counts on each chain it lives on, so it
            reflects value reachable from that chain, not chain-exclusive supply.
          </p>
        </div>
      </main>
    </>
  );
}

import { useEffect } from 'react';
import { useRoute, Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO, addStructuredData } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { ArrowLeft, Layers } from 'lucide-react';
import { type SafetyGrade } from '@shared/safety-score';

const GRADE_BADGE: Record<SafetyGrade, string> = {
  A: 'bg-[#00D26A] text-white border-[#00D26A]',
  B: 'bg-[#5BB318] text-white border-[#5BB318]',
  C: 'bg-[#F5A524] text-black border-[#F5A524]',
  D: 'bg-[#E5484D] text-white border-[#E5484D]',
  UNRATED: 'bg-gray-200 text-gray-600 border-gray-300',
};
const DIST_TONE: Record<string, string> = {
  A: 'text-[#00B85C]', B: 'text-[#4A9614]', C: 'text-[#C77F0A]', D: 'text-[#C13438]', UNRATED: 'text-gray-400',
};

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export default function ChainDetail() {
  const [, params] = useRoute('/chains/:chain');
  const chain = params?.chain ? decodeURIComponent(params.chain) : '';
  const { data, isLoading } = trpc.stablecoins.chainDetail.useQuery(
    { chain },
    { enabled: !!chain, staleTime: 10 * 60 * 1000 },
  );

  useEffect(() => {
    if (!data) {
      updateSEO({ title: `Stablecoins on ${chain} | Stablecoin Intelligence`, description: `Stablecoins deployed on ${chain}.` });
      return;
    }
    updateSEO({
      title: `Stablecoins on ${data.chain} — ${data.count} coins | Stablecoin Intelligence`,
      description: `Every stablecoin deployed on ${data.chain}: ${data.count} coins, ${fmtUsd(data.mcapAccessible)} accessible market cap, each with an independent A–D safety grade.`,
      url: `https://example.com/chains/${encodeURIComponent(data.chain)}`,
    });
    addStructuredData({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Stablecoins on ${data.chain}`,
      numberOfItems: data.coins.length,
      itemListElement: data.coins.slice(0, 25).map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: `${c.ticker} — Safety grade ${c.grade}`,
        url: `https://example.com/stablecoins/${c.ticker.toLowerCase()}`,
      })),
    });
  }, [data, chain]);

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <Link href="/chains" className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-gray-500 hover:text-[#00D26A] transition mb-6">
            <ArrowLeft className="w-3.5 h-3.5" /> All chains
          </Link>

          {isLoading ? (
            <div className="space-y-2">
              <div className="h-10 bg-gray-100 w-64 mb-6 animate-pulse" />
              {Array.from({ length: 10 }).map((_, i) => <div key={i} className="h-12 bg-gray-100 animate-pulse" />)}
            </div>
          ) : !data ? (
            <div className="py-16 text-center">
              <Layers className="w-10 h-10 text-gray-300 mx-auto mb-4" />
              <h1 className="text-2xl font-bold mb-2">No stablecoins found on “{chain}”</h1>
              <p className="text-gray-500 mb-6">We don’t currently track any stablecoins on this chain.</p>
              <Link href="/chains" className="inline-flex items-center gap-1 text-sm font-bold text-[#00D26A] hover:underline">Browse all chains →</Link>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-2">
                <Layers className="w-5 h-5 text-[#00D26A]" />
                <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Chain</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
                Stablecoins on <span className="text-[#00D26A]">{data.chain}</span>
              </h1>
              <p className="text-gray-600 max-w-2xl leading-relaxed mb-6">
                <span className="font-bold text-gray-900">{data.count.toLocaleString()}</span> stablecoins are deployed on {data.chain},
                with <span className="font-bold text-gray-900">{fmtUsd(data.mcapAccessible)}</span> in accessible market cap. Each carries an independent Stablecoin Intelligence safety grade.
              </p>

              <div className="flex flex-wrap gap-4 mb-8 pb-6 border-b border-black/10">
                {(['A', 'B', 'C', 'D', 'UNRATED'] as const).map((g) => (
                  <div key={g} className="flex items-baseline gap-1.5">
                    <span className={`text-2xl font-bold ${DIST_TONE[g]}`}>{data.distribution[g] ?? 0}</span>
                    <span className="text-xs font-bold uppercase tracking-wide text-gray-500">{g === 'UNRATED' ? 'Unrated' : `Grade ${g}`}</span>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto border border-black">
                <table className="w-full text-sm">
                  <thead className="bg-[#f4f4f2] border-b border-black/20 text-[10px] uppercase tracking-widest text-gray-500">
                    <tr>
                      <th className="text-left px-3 py-2 font-bold w-10">#</th>
                      <th className="text-left px-3 py-2 font-bold">Coin</th>
                      <th className="text-right px-3 py-2 font-bold hidden sm:table-cell">Market cap</th>
                      <th className="text-right px-3 py-2 font-bold w-20">Score</th>
                      <th className="text-center px-3 py-2 font-bold w-16">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.coins.map((c, i) => (
                      <tr key={c.ticker} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="px-3 py-2 text-gray-400 font-mono text-xs">{i + 1}</td>
                        <td className="px-3 py-2">
                          <Link href={`/stablecoins/${c.ticker}`} className="flex items-center gap-2 group min-w-0">
                            <StablecoinLogo imageUrl={c.imageUrl} name={c.name} ticker={c.ticker} size="sm" className="flex-shrink-0" />
                            <span className="font-bold truncate group-hover:text-[#00D26A] transition">{c.ticker}</span>
                            <span className="text-gray-400 text-xs truncate hidden sm:inline">{c.name}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs text-gray-600 hidden sm:table-cell">{c.marketCap > 0 ? fmtUsd(c.marketCap) : '—'}</td>
                        <td className="px-3 py-2 text-right font-mono text-xs text-gray-500">{c.overall != null ? <>{c.overall}<span className="text-gray-300">/100</span></> : '—'}</td>
                        <td className="px-3 py-2">
                          <div className="flex justify-center">
                            <span className={`inline-flex items-center justify-center w-8 h-8 border-2 font-bold text-sm ${GRADE_BADGE[c.grade as SafetyGrade]}`}>{c.grade === 'UNRATED' ? '—' : c.grade}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}

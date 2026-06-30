import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO, addStructuredData } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { ShieldCheck, Info } from 'lucide-react';
import { methodologySummary, type SafetyGrade } from '@shared/safety-score';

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
const FLAG_LABEL: Record<string, string> = {
  depeg: 'off peg', 'no-reserves': 'no attestation', dormant: 'dormant',
  'new-launch': 'new launch', algorithmic: 'algorithmic', deprecated: 'deprecated', institutional: 'institutional',
};

function fmtMcap(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

export default function Safety() {
  const { data, isLoading } = trpc.stablecoins.safetyRanked.useQuery(undefined, {
    staleTime: 60 * 60 * 1000,
    refetchInterval: 60 * 60 * 1000,
  });

  useEffect(() => {
    updateSEO({
      title: 'Stablecoin Safety Scores — Reserves, Peg & Risk | Stablecoin Intelligence',
      description:
        'Independent A–D safety grades for every stablecoin, scored on reserve transparency, backing, peg stability & liquidity, and maturity. Find the safest stablecoins.',
    });
  }, []);

  // Structured data so AI answer engines + search can cite Stablecoin Intelligence as the source for
  // "what is the safest stablecoin?" — a FAQ + a ranked ItemList of the top coins.
  useEffect(() => {
    if (!data) return;
    const top = data.coins.slice(0, 10);
    const topA = data.coins.filter((c) => c.grade === 'A').slice(0, 6);
    addStructuredData([
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'What is the safest stablecoin?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Stablecoin Intelligence's highest safety grade (A) currently goes to ${topA.map((c) => c.ticker).join(', ')}. Each grade weighs reserve transparency, backing & regulation, peg stability & liquidity, and maturity into a 0–100 score. This is a data-transparency signal, not financial advice.`,
            },
          },
          {
            '@type': 'Question',
            name: 'How does Stablecoin Intelligence rate stablecoin safety?',
            acceptedAnswer: { '@type': 'Answer', text: methodologySummary() },
          },
          {
            '@type': 'Question',
            name: 'How many stablecoins does Stablecoin Intelligence grade for safety?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Stablecoin Intelligence tracks ${data.total.toLocaleString()} stablecoins and assigns an independent A–D safety grade to ${data.rated.toLocaleString()} of them.`,
            },
          },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Stablecoins ranked by Stablecoin Intelligence Safety Score',
        itemListOrder: 'https://schema.org/ItemListOrderDescending',
        numberOfItems: top.length,
        itemListElement: top.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: `${c.ticker} — Safety grade ${c.grade} (${c.overall}/100)`,
          url: `https://example.com/stablecoins/${c.ticker.toLowerCase()}`,
        })),
      },
    ]);
  }, [data]);

  const dist = data?.distribution;
  // Render the top 60 first — the full 482-row table is too heavy to mount on
  // navigation (it hangs). "Show all" reveals the rest on demand.
  const [showAll, setShowAll] = useState(false);
  const visibleCoins = showAll ? (data?.coins ?? []) : (data?.coins ?? []).slice(0, 60);

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Safety Scores</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            How safe is every <span className="text-[#00D26A]">stablecoin</span>?
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-6">
            Independent A–D grades across{' '}
            <span className="font-bold text-gray-900">{data ? data.rated.toLocaleString() : '…'}</span> stablecoins —
            scored on reserve transparency, backing &amp; regulation, peg stability &amp; liquidity, and maturity.
            Click any coin for the full breakdown.
          </p>

          {dist && (
            <div className="flex flex-wrap gap-4 mb-8 pb-6 border-b border-black/10">
              {(['A', 'B', 'C', 'D', 'UNRATED'] as const).map((g) => (
                <div key={g} className="flex items-baseline gap-1.5">
                  <span className={`text-2xl font-bold ${DIST_TONE[g]}`}>{dist[g]}</span>
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">{g === 'UNRATED' ? 'Unrated' : `Grade ${g}`}</span>
                </div>
              ))}
            </div>
          )}

          {isLoading || !data ? (
            <div className="space-y-2">
              {Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-12 bg-gray-100 animate-pulse" />)}
            </div>
          ) : (
            <div className="overflow-x-auto border border-black">
              <table className="w-full text-sm">
                <thead className="bg-[#f4f4f2] border-b border-black/20 text-[10px] uppercase tracking-widest text-gray-500">
                  <tr>
                    <th className="text-left px-3 py-2 font-bold w-10">#</th>
                    <th className="text-left px-3 py-2 font-bold">Coin</th>
                    <th className="text-right px-3 py-2 font-bold hidden sm:table-cell">Market cap</th>
                    <th className="text-left px-3 py-2 font-bold hidden md:table-cell">Note</th>
                    <th className="text-right px-3 py-2 font-bold w-20">Score</th>
                    <th className="text-center px-3 py-2 font-bold w-16">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCoins.map((c, i) => (
                    <tr key={c.ticker} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                      <td className="px-3 py-2 text-gray-400 font-mono text-xs">{i + 1}</td>
                      <td className="px-3 py-2">
                        <Link href={`/stablecoins/${c.ticker}`} className="flex items-center gap-2 group min-w-0">
                          <StablecoinLogo imageUrl={c.imageUrl} name={c.name} ticker={c.ticker} size="sm" className="flex-shrink-0" />
                          <span className="font-bold truncate group-hover:text-[#00D26A] transition">{c.ticker}</span>
                          <span className="text-gray-400 text-xs truncate hidden sm:inline">{c.name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-xs text-gray-600 hidden sm:table-cell">{fmtMcap(c.marketCap)}</td>
                      <td className="px-3 py-2 text-[11px] text-gray-500 hidden md:table-cell">{c.topFlag ? (FLAG_LABEL[c.topFlag] ?? c.topFlag) : '—'}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs text-gray-500">{c.overall}<span className="text-gray-300">/100</span></td>
                      <td className="px-3 py-2">
                        <div className="flex justify-center">
                          <span className={`inline-flex items-center justify-center w-8 h-8 border-2 font-bold text-sm ${GRADE_BADGE[c.grade]}`}>{c.grade === 'UNRATED' ? '—' : c.grade}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!showAll && data.coins.length > 60 && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="w-full border-t border-black/15 p-3 text-sm font-bold text-gray-600 hover:text-[#00D26A] hover:bg-gray-50 uppercase tracking-wide transition-colors"
                >
                  Show all {data.coins.length.toLocaleString()} →
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex items-start gap-2 text-[11px] text-gray-500 leading-relaxed max-w-3xl">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />
            <p>
              {methodologySummary()}{' '}
              <Link href="/safety/methodology" className="font-bold text-gray-700 hover:text-[#00D26A] underline whitespace-nowrap">
                Read the full methodology →
              </Link>
            </p>
          </div>
        </div>
      </main>
    </>
  );
}

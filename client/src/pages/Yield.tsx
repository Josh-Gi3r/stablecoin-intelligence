import { useEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { Percent, AlertTriangle } from 'lucide-react';
import { type SafetyGrade } from '@shared/safety-score';
import { YIELD_TIERS, type YieldTier } from '@shared/yield-classify';

const TIER_ORDER: YieldTier[] = ['tbill', 'sustainable', 'elevated', 'speculative'];
const TIER_STYLE: Record<YieldTier, { chipBg: string; chipText: string; dot: string }> = {
  tbill: { chipBg: 'bg-[#E7F9EF] border-[#00D26A]', chipText: 'text-[#00713A]', dot: 'bg-[#00D26A]' },
  sustainable: { chipBg: 'bg-[#EFF8E3] border-[#5BB318]', chipText: 'text-[#3B6D11]', dot: 'bg-[#5BB318]' },
  elevated: { chipBg: 'bg-[#FEF3DD] border-[#F5A524]', chipText: 'text-[#854F0B]', dot: 'bg-[#F5A524]' },
  speculative: { chipBg: 'bg-[#FCEBEB] border-[#E5484D]', chipText: 'text-[#A32D2D]', dot: 'bg-[#E5484D]' },
};

const GRADE_BADGE: Record<SafetyGrade, string> = {
  A: 'bg-[#00D26A] text-white border-[#00D26A]',
  B: 'bg-[#5BB318] text-white border-[#5BB318]',
  C: 'bg-[#F5A524] text-black border-[#F5A524]',
  D: 'bg-[#E5484D] text-white border-[#E5484D]',
  UNRATED: 'bg-gray-200 text-gray-600 border-gray-300',
};

export default function Yield() {
  const { data, isLoading } = trpc.stablecoins.byYield.useQuery(undefined, { staleTime: 10 * 60 * 1000 });

  useEffect(() => {
    updateSEO({
      title: 'Stablecoin Yield — Real Yield vs Risky Yield, Ranked | Stablecoin Intelligence',
      description:
        'Which stablecoins pay you, and which yields are real. Every yielding stablecoin tiered from T-bill-backed (real) to high-risk (incentivized) — APY is not safety.',
      url: 'https://example.com/yield',
    });
  }, []);

  const coins = data?.coins ?? [];
  const tc = data?.tierCounts;

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <Percent className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Yield</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            Which stablecoins <span className="text-[#00D26A]">pay you</span>?
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-6">
            Some stablecoins pay you just for holding them; others you put to work in DeFi. But the headline APY
            hides everything that matters — so we tier every yield by where it actually comes from and how durable it is.
          </p>

          {/* APY ≠ safety warning */}
          <div className="border-2 border-black bg-[#FEF3DD] p-4 mb-8 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#854F0B] flex-shrink-0 mt-0.5" />
            <p className="text-sm text-[#5a3a00] leading-relaxed">
              <span className="font-bold">APY is not safety.</span> The biggest numbers almost always carry the biggest
              risk — incentivized, thin, or leveraged pools that fade fast. The sustainable “real” yield is the T-bill
              rate (~4–5%). Always weigh the coin’s safety grade <span className="font-bold">and</span> the protocol.
            </p>
          </div>

          {/* Tier legend */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {TIER_ORDER.map((t) => {
              const meta = YIELD_TIERS[t];
              const s = TIER_STYLE[t];
              return (
                <div key={t} className="border border-black p-3">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`w-2.5 h-2.5 ${s.dot}`} />
                    <span className="font-bold text-sm">{meta.label}</span>
                    {tc && <span className="text-gray-400 text-xs ml-auto font-mono">{tc[t] ?? 0}</span>}
                  </div>
                  <p className="text-[11px] text-gray-500 leading-snug">{meta.note}</p>
                </div>
              );
            })}
          </div>

          {isLoading || !data ? (
            <div className="space-y-2">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-12 bg-gray-100 animate-pulse" />)}</div>
          ) : (
            <div className="overflow-x-auto border border-black">
              <table className="w-full text-sm">
                <thead className="bg-[#f4f4f2] border-b border-black/20 text-[10px] uppercase tracking-widest text-gray-500">
                  <tr>
                    <th className="text-left px-3 py-2 font-bold w-10">#</th>
                    <th className="text-left px-3 py-2 font-bold">Coin</th>
                    <th className="text-right px-3 py-2 font-bold w-20">APY</th>
                    <th className="text-left px-3 py-2 font-bold w-28">Yield tier</th>
                    <th className="text-left px-3 py-2 font-bold hidden md:table-cell">Earn by</th>
                    <th className="text-center px-3 py-2 font-bold w-16">Safety</th>
                  </tr>
                </thead>
                <tbody>
                  {coins.map((c, i) => {
                    const s = TIER_STYLE[c.tier];
                    return (
                      <tr key={c.ticker} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="px-3 py-2 text-gray-400 font-mono text-xs">{i + 1}</td>
                        <td className="px-3 py-2">
                          <Link href={`/stablecoins/${c.ticker}`} className="flex items-center gap-2 group min-w-0">
                            <StablecoinLogo imageUrl={c.imageUrl} name={c.name} ticker={c.ticker} size="sm" className="flex-shrink-0" />
                            <span className="font-bold truncate group-hover:text-[#00D26A] transition">{c.ticker}</span>
                            <span className="text-gray-400 text-xs truncate hidden sm:inline">{c.name}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-xs">
                          {c.native ? <span className="text-gray-500">~4–5%</span> : c.defiApy != null ? `${c.defiApy.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 border text-[10px] font-bold uppercase tracking-wide ${s.chipBg} ${s.chipText}`}>
                            <span className={`w-1.5 h-1.5 ${s.dot}`} />
                            {YIELD_TIERS[c.tier].label}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-gray-500 hidden md:table-cell">
                          {c.native ? 'Hold — accrues by design' : c.topPool ? `Deposit · ${c.topPool.project} (${c.topPool.chain})` : 'Deposit in DeFi'}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-center">
                            <span className={`inline-flex items-center justify-center w-8 h-8 border-2 font-bold text-sm ${GRADE_BADGE[c.grade as SafetyGrade] ?? GRADE_BADGE.UNRATED}`}>
                              {c.grade === 'UNRATED' ? '—' : c.grade}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-black/10 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-gray-600">
            <Link href="/chains" className="hover:text-[#00D26A] transition">Explore by chain →</Link>
            <Link href="/currencies" className="hover:text-[#00D26A] transition">Explore by currency →</Link>
          </div>

          <p className="text-[11px] text-gray-400 mt-6 max-w-3xl leading-relaxed">
            Native (hold-to-earn) APY is the prevailing short-term Treasury rate; deposit APY is the best available
            DeFi pool from DeFiLlama. Tiers reflect the *source and durability* of the yield, not its size. This is
            data, not financial advice — do your own research.
          </p>
        </div>
      </main>
    </>
  );
}

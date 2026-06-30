import { useEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO, addStructuredData } from '@/lib/seo';
import { ShieldCheck, Database, Landmark, Activity, Layers, ArrowLeft } from 'lucide-react';
import {
  WEIGHTS_WITH_RESERVES,
  WEIGHTS_NO_RESERVES,
  SAFETY_GRADE_META,
  methodologySummary,
  type SafetyGrade,
} from '@shared/safety-score';

const PILLARS = [
  {
    key: 'reserves', icon: Database, name: 'Reserves',
    q: 'Is the backing real and verified?',
    body: 'Whether the issuer publishes reserve attestations or on-chain proof, how strong that evidence is (on-chain proof > third-party attestation > self-reported), and how recent it is. The single biggest driver when present.',
  },
  {
    key: 'backing', icon: Landmark, name: 'Backing & regulation',
    q: 'What stands behind the peg, and who oversees it?',
    body: 'The collateral model (fiat / T-bill > crypto-collateralised > algorithmic / synthetic) plus regulatory standing — license type, regulator, auditor. Fiat and treasury backing score highest; algorithmic lowest.',
  },
  {
    key: 'stability', icon: Activity, name: 'Peg & liquidity',
    q: 'Does it hold the peg, and can you get out?',
    body: 'How far the coin trades below its $1 redemption value (above-peg is treated as yield, not risk), plus traded volume relative to market cap as a liquidity proxy. A thin market is a risk even at a perfect peg.',
  },
  {
    key: 'maturity', icon: Layers, name: 'Maturity',
    q: 'Is it proven at scale?',
    body: 'Market-cap scale, multi-chain footprint, and time tracked. Scale dominates — a coin that has not reached real size has no liquidity to absorb a run and no track record to lean on.',
  },
];

const PRINCIPLES = [
  { h: 'A de-peg is asymmetric', p: 'Only trading BELOW $1 counts against a coin. Sustained price above $1 is yield accrual (USYC, USDM trade ~$1.08 by design) or a demand premium — not a safety risk.' },
  { h: 'Scale is a safety signal', p: 'The top grade requires real market cap (≥ $50M). A clean-looking micro-cap with no liquidity and no track record cannot be “safest”, so we cap its score — not just its letter.' },
  { h: 'Missing reserves is not failure', p: 'A coin without an attestation is never punished with a zero. We redistribute that weight to the pillars we CAN verify and cap confidence — we just can’t fully vouch for the backing.' },
  { h: 'Bad peg data can’t fake a collapse', p: 'A coin tagged USD but trading wildly off $1 is almost always mis-tagged (a rouble or lira coin), not a 98%-collapsed dollar. We leave its peg unscored rather than fabricate a catastrophe.' },
  { h: 'Age is de-weighted', p: 'Our “first seen” date is when Stablecoin Intelligence began tracking a coin, not its genesis — so age is only a minor input. Scale and chain footprint carry maturity, not how long we’ve watched it.' },
];

const GRADE_BANDS: { grade: SafetyGrade; range: string }[] = [
  { grade: 'A', range: '80–100' },
  { grade: 'B', range: '60–79' },
  { grade: 'C', range: '40–59' },
  { grade: 'D', range: 'below 40' },
  { grade: 'UNRATED', range: 'no public market' },
];

const GRADE_BADGE: Record<SafetyGrade, string> = {
  A: 'bg-[#00D26A] text-white border-[#00D26A]',
  B: 'bg-[#5BB318] text-white border-[#5BB318]',
  C: 'bg-[#F5A524] text-black border-[#F5A524]',
  D: 'bg-[#E5484D] text-white border-[#E5484D]',
  UNRATED: 'bg-gray-200 text-gray-600 border-gray-300',
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function SafetyMethodology() {
  useEffect(() => {
    updateSEO({
      title: 'Safety Score Methodology — How Stablecoin Intelligence Grades Stablecoins | Stablecoin Intelligence',
      description:
        'Exactly how Stablecoin Intelligence computes its independent A–D stablecoin safety grades: four weighted pillars (reserves, backing & regulation, peg & liquidity, maturity), the scoring rules, and what the grade does and does not mean.',
      url: 'https://example.com/safety/methodology',
    });
    addStructuredData({
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'Stablecoin Intelligence Stablecoin Safety Score Methodology',
      description: methodologySummary(),
      author: { '@type': 'Organization', name: 'Stablecoin Intelligence' },
      publisher: { '@type': 'Organization', name: 'Stablecoin Intelligence' },
      mainEntityOfPage: 'https://example.com/safety/methodology',
    });
  }, []);

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12 max-w-4xl">
          <Link href="/safety" className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-gray-500 hover:text-[#00D26A] transition mb-6">
            <ArrowLeft className="w-3.5 h-3.5" /> Safety Scores
          </Link>

          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Methodology</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            How Stablecoin Intelligence scores <span className="text-[#00D26A]">safety</span>
          </h1>
          <p className="text-gray-600 text-lg leading-relaxed mb-3">
            Every stablecoin gets one 0–100 score and an A–D grade, computed from four weighted pillars. The score is fully transparent, data-driven, and <span className="font-bold text-black">never influenced by payment, partnership, or placement</span>.
          </p>
          <p className="text-gray-500 leading-relaxed mb-10">
            It is a data-transparency signal — a structured read of what is publicly verifiable about a coin — <span className="font-bold text-gray-700">not financial advice</span>, and not a guarantee against de-peg, regulatory change, or issuer failure.
          </p>

          <h2 className="text-2xl font-bold tracking-tight mb-5 pb-2 border-b-2 border-black">The four pillars</h2>
          <div className="grid sm:grid-cols-2 gap-4 mb-12">
            {PILLARS.map((p) => (
              <div key={p.key} className="border border-black p-5">
                <div className="flex items-center gap-2.5 mb-2.5">
                  <div className="w-8 h-8 bg-[#00D26A] flex items-center justify-center flex-shrink-0">
                    <p.icon className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="font-bold text-gray-900">{p.name}</h3>
                </div>
                <p className="text-sm font-bold text-gray-700 mb-1.5">{p.q}</p>
                <p className="text-sm text-gray-500 leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-3 pb-2 border-b-2 border-black">How the pillars are weighted</h2>
          <p className="text-gray-500 leading-relaxed mb-5">
            When a coin publishes reserves, that evidence carries the most weight. When it doesn’t, we don’t punish it with a zero — we redistribute the weight onto the pillars we can independently verify, and cap the confidence rating.
          </p>
          <div className="overflow-x-auto border border-black mb-12">
            <table className="w-full text-sm">
              <thead className="bg-[#f4f4f2] border-b border-black/20 text-[10px] uppercase tracking-widest text-gray-500">
                <tr>
                  <th className="text-left px-4 py-2.5 font-bold">Pillar</th>
                  <th className="text-right px-4 py-2.5 font-bold">With reserves</th>
                  <th className="text-right px-4 py-2.5 font-bold">Without reserves</th>
                </tr>
              </thead>
              <tbody>
                {([
                  ['Reserves', WEIGHTS_WITH_RESERVES.reserves, WEIGHTS_NO_RESERVES.reserves],
                  ['Backing & regulation', WEIGHTS_WITH_RESERVES.backing, WEIGHTS_NO_RESERVES.backing],
                  ['Peg & liquidity', WEIGHTS_WITH_RESERVES.stability, WEIGHTS_NO_RESERVES.stability],
                  ['Maturity', WEIGHTS_WITH_RESERVES.maturity, WEIGHTS_NO_RESERVES.maturity],
                ] as [string, number, number][]).map(([name, w, nw]) => (
                  <tr key={name} className="border-b border-gray-100">
                    <td className="px-4 py-2.5 text-gray-700">{name}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900">{pct(w)}</td>
                    <td className={`px-4 py-2.5 text-right font-mono ${nw === 0 ? 'text-gray-300' : 'text-gray-900'}`}>{pct(nw)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-5 pb-2 border-b-2 border-black">Principles that keep it honest</h2>
          <div className="space-y-4 mb-12">
            {PRINCIPLES.map((pr) => (
              <div key={pr.h} className="border-l-2 border-[#00D26A] pl-4">
                <h3 className="font-bold text-gray-900 mb-1">{pr.h}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{pr.p}</p>
              </div>
            ))}
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-5 pb-2 border-b-2 border-black">The grades</h2>
          <div className="space-y-2.5 mb-6">
            {GRADE_BANDS.map((g) => (
              <div key={g.grade} className="flex items-center gap-4 border border-gray-200 p-3">
                <span className={`inline-flex items-center justify-center w-10 h-10 border-2 font-bold flex-shrink-0 ${GRADE_BADGE[g.grade]}`}>
                  {g.grade === 'UNRATED' ? '—' : g.grade}
                </span>
                <div>
                  <span className="font-bold text-gray-900">{SAFETY_GRADE_META[g.grade].label}</span>
                  <span className="text-gray-400 text-sm"> · {g.range}</span>
                </div>
              </div>
            ))}
          </div>
          <p className="text-gray-500 leading-relaxed mb-12">
            Each grade also carries a <span className="font-bold text-gray-700">confidence</span> level — high, medium, or low — for how much verifiable data we leaned on. Without a reserve attestation, confidence is capped at medium: we can score the coin, but we can’t fully vouch for its backing. Coins with no public secondary market (deprecated or purely institutional) are shown as <span className="font-bold text-gray-700">UNRATED</span> rather than given a misleading letter.
          </p>

          <div className="border-2 border-black bg-[#fafafa] p-5 sm:p-6">
            <h2 className="text-lg font-bold tracking-tight mb-3">What the Safety Score is not</h2>
            <p className="text-sm text-gray-600 leading-relaxed">{methodologySummary()}</p>
          </div>
        </div>
      </main>
    </>
  );
}

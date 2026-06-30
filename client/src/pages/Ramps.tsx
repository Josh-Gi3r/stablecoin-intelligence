import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';
import { ArrowLeftRight, ExternalLink, ArrowRight } from 'lucide-react';
import { UPSTREAM_SITE_URL } from '@shared/upstream-supported';

interface RampCompany {
  name: string;
  section?: string;
  category?: string;
  tagline?: string;
  description?: string;
  website?: string;
  stage?: string;
}

// Category → friendly heading + what it does. Order = the order shown.
const CATEGORY_META: { key: string; label: string; blurb: string }[] = [
  { key: 'Licensed On/Off-Ramp', label: 'Buy & sell — licensed ramps', blurb: 'Convert between fiat and stablecoins through a regulated provider. The front door in and out.' },
  { key: 'Card Issuers', label: 'Spend — card issuers', blurb: 'Stablecoin-linked debit and credit cards, accepted wherever cards are.' },
  { key: 'Non-Card Payments', label: 'Send & pay — non-card rails', blurb: 'Pay out, settle and move money in stablecoins without a card.' },
];

function RampCard({ c }: { c: RampCompany }) {
  const inner = (
    <div className="group border border-black p-4 h-full flex flex-col hover:shadow-[5px_5px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all">
      <div className="flex items-center justify-between mb-1.5 gap-2">
        <span className="font-bold truncate group-hover:text-[#00D26A] transition">{c.name}</span>
        {c.website && <ExternalLink className="w-3.5 h-3.5 text-gray-300 group-hover:text-[#00D26A] transition flex-shrink-0" />}
      </div>
      <p className="text-xs text-gray-500 leading-snug flex-1">{c.tagline || c.description || ''}</p>
      {c.stage && (
        <span className="mt-2.5 inline-block w-fit text-[9px] font-bold uppercase tracking-wider bg-gray-100 text-gray-500 px-1.5 py-0.5">{c.stage}</span>
      )}
    </div>
  );
  return c.website ? (
    <a href={c.website} target="_blank" rel="noopener noreferrer" className="block">{inner}</a>
  ) : (
    <div>{inner}</div>
  );
}

export default function Ramps() {
  const [companies, setCompanies] = useState<RampCompany[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    updateSEO({
      title: 'Stablecoin On/Off Ramps — How to Get In & Out | Stablecoin Intelligence',
      description:
        'The access layer for stablecoins: licensed on/off-ramps, card issuers and payment rails that connect fiat to stablecoins — Stripe, Coinbase, MoonPay, Banxa, Visa and more.',
      url: 'https://example.com/ramps',
    });
    fetch('/fx-directory.json')
      .then((r) => r.json())
      .then((j) => {
        setCompanies((j.companies || []).filter((c: RampCompany) => c.section === 'On/Off-Ramps'));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    return CATEGORY_META.map((m) => ({ ...m, items: companies.filter((c) => c.category === m.key) })).filter((g) => g.items.length);
  }, [companies]);

  return (
    <>
      <Header />
      <main id="main-content" className="bg-white min-h-screen">
        <div className="container pt-[69px] sm:pt-[77px] pb-8 sm:pb-12">
          <div className="flex items-center gap-2 mb-2">
            <ArrowLeftRight className="w-5 h-5 text-[#00D26A]" />
            <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">On / off ramps</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-3">
            Getting <span className="text-[#00D26A]">in & out</span>
          </h1>
          <p className="text-gray-600 max-w-2xl leading-relaxed mb-8">
            The access layer — where fiat meets stablecoins. The licensed ramps, card issuers and payment rails that
            let you buy, sell, spend and send stablecoins in the real world.
          </p>

          {/* Featured: partner swap provider */}
          <a
            href={UPSTREAM_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group block mb-10 bg-black text-white border-2 border-black p-5 hover:bg-[#00D26A] hover:text-black transition-colors"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">On-chain · featured</div>
                <div className="text-lg font-bold">Swap stablecoins instantly</div>
                <p className="text-sm opacity-90 mt-0.5 max-w-xl">Connect your preferred stablecoin swap provider here.</p>
              </div>
              <ArrowRight className="w-6 h-6 flex-shrink-0 group-hover:translate-x-1 transition-transform" />
            </div>
          </a>

          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-24 bg-gray-100 animate-pulse" />)}
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} className="mb-10">
                <h2 className="text-2xl font-bold tracking-tight mb-1">{g.label}</h2>
                <p className="text-gray-500 text-sm mb-4">{g.blurb} <span className="text-gray-400">· {g.items.length}</span></p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {g.items.map((c) => <RampCard key={c.name} c={c} />)}
                </div>
              </section>
            ))
          )}

          <p className="text-[11px] text-gray-400 mt-2 max-w-3xl leading-relaxed">
            A curated map of the on/off-ramp landscape, drawn from the Stablecoin Intelligence directory. Availability, supported
            currencies, chains and fees vary by provider and region — always check the provider directly.
          </p>

          <div className="mt-6 pt-4 border-t border-black/10">
            <Link href="/fx-directory" className="text-sm font-bold text-gray-600 hover:text-[#00D26A] transition">
              See the full stablecoin company directory →
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}

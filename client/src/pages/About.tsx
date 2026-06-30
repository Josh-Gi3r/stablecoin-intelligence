import { useEffect } from 'react';
import { Link } from 'wouter';
import { addStructuredData } from '@/lib/seo';

export default function About() {
  useEffect(() => {
    document.title = 'About Stablecoin Intelligence | Stablecoin Intelligence Platform';
    // Organization + WebPage structured data for E-E-A-T
    addStructuredData({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': 'https://example.com/#organization',
          name: 'Stablecoin Intelligence',
          url: 'https://example.com',
          logo: {
            '@type': 'ImageObject',
            url: 'https://example.com/stablecoinintel-logo-white.png',
          },
          description:
            'Stablecoin Intelligence is a stablecoin intelligence and market data platform built by engineers, quantitative analysts, and financial researchers with over a decade of experience in blockchain, digital assets, FX, and payments infrastructure.',
          founder: {
            '@type': 'Person',
            '@id': 'https://example.com/#founder',
            name: 'Your Name',
            jobTitle: 'Director & Core Contributor, Stablecoin Intelligence',
            url: 'https://example.com/about',
          },
        },
        {
          '@type': 'Person',
          '@id': 'https://example.com/#founder',
          name: 'Your Name',
          jobTitle: 'Director & Core Contributor, Stablecoin Intelligence',
          url: 'https://example.com/about',
          worksFor: [
            {
              '@type': 'Organization',
              name: 'Stablecoin Intelligence',
              url: 'https://example.com',
            },
          ],
          knowsAbout: [
            'Stablecoins',
            'Digital Assets',
            'Blockchain',
            'Foreign Exchange',
            'Payments Infrastructure',
            'DeFi',
            'Tokenization',
            'Growth Strategy',
          ],
        },
        {
          '@type': 'WebPage',
          '@id': 'https://example.com/about',
          url: 'https://example.com/about',
          name: 'About Stablecoin Intelligence',
          description:
            'Learn about the team behind Stablecoin Intelligence — engineers, quants, and researchers with a decade of experience in stablecoins, blockchain, FX, and digital finance.',
          isPartOf: {
            '@id': 'https://example.com/#organization',
          },
        },
      ],
    });
  }, []);

  return (
    <div className="min-h-screen bg-white text-black font-mono">

      {/* Hero */}
      <section className="border-b border-black">
        <div className="container max-w-5xl mx-auto py-20">
          <div className="mb-4">
            <span className="text-xs font-bold tracking-widest text-[#00D26A] uppercase">About Stablecoin Intelligence</span>
          </div>
          <h1 className="text-5xl md:text-7xl font-black uppercase leading-none mb-8 tracking-tight">
            Built by people<br />
            who live in<br />
            <span className="text-[#00D26A]">this market.</span>
          </h1>
          <p className="text-lg md:text-xl text-gray-600 max-w-2xl leading-relaxed">
            Stablecoin Intelligence is not a news aggregator. It is a market intelligence platform built by a team of engineers, quantitative analysts, financial researchers, and payments professionals who have spent the last decade inside blockchain, stablecoin infrastructure, FX markets, and digital finance.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="border-b border-black">
        <div className="container max-w-5xl mx-auto py-16">
          <div className="grid md:grid-cols-2 gap-12 items-start">
            <div>
              <h2 className="text-3xl font-black uppercase mb-6">Our Mission</h2>
              <p className="text-gray-700 leading-relaxed mb-4">
                The stablecoin market is one of the most consequential and least understood corners of global finance. Over $200 billion in stablecoin value moves through the global financial system daily, yet the tools available to understand it remain fragmented, delayed, and built for generalists.
              </p>
              <p className="text-gray-700 leading-relaxed mb-4">
                Stablecoin Intelligence was built to change that. We track over 570 stablecoins in real time, publish original research and breaking news, and provide the data infrastructure that traders, institutions, and developers need to operate with confidence in this market.
              </p>
              <p className="text-gray-700 leading-relaxed">
                We are an independent stablecoin intelligence platform focused on delivering accurate, timely, and comprehensive data across the global stablecoin ecosystem.
              </p>
            </div>
            <div className="space-y-6">
              {[
                { label: '570+', desc: 'Stablecoins tracked in real time' },
                { label: '40+', desc: 'Jurisdictions covered' },
                { label: '115+', desc: 'Licensed stablecoins in our network' },
                { label: '10+', desc: 'Years of combined experience in blockchain and digital finance' },
              ].map((stat) => (
                <div key={stat.label} className="border border-black p-5" style={{ boxShadow: '4px 4px 0px #000' }}>
                  <div className="text-4xl font-black text-[#00D26A]">{stat.label}</div>
                  <div className="text-sm text-gray-600 mt-1">{stat.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* What We Cover */}
      <section className="border-b border-black bg-black text-white">
        <div className="container max-w-5xl mx-auto py-16">
          <h2 className="text-3xl font-black uppercase mb-10">What We Cover</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                title: 'Stablecoin Markets',
                desc: 'Real-time prices, market caps, volumes, and peg stability for 570+ stablecoins across all major blockchains and jurisdictions.',
              },
              {
                title: 'Digital Assets & DeFi',
                desc: 'Tokenization, on-chain finance, DeFi protocols, and the convergence of traditional finance with blockchain infrastructure.',
              },
              {
                title: 'Payments & Neobanks',
                desc: 'Cross-border payments, neobank strategy, card networks, and the infrastructure layer reshaping how money moves globally.',
              },
              {
                title: 'Regulation & Policy',
                desc: 'GENIUS Act, MiCA, DORA, and the global regulatory landscape shaping the future of digital money and stablecoin issuance.',
              },
              {
                title: 'FX & Macro',
                desc: 'Foreign exchange dynamics, geopolitical risk, central bank policy, and their intersection with digital asset markets.',
              },
              {
                title: 'Institutional Finance',
                desc: 'How banks, asset managers, and payment networks are integrating stablecoins, tokenized assets, and blockchain rails.',
              },
            ].map((item) => (
              <div key={item.title} className="border border-gray-700 p-5 hover:border-[#00D26A] transition-colors">
                <h3 className="font-black uppercase text-sm text-[#00D26A] mb-2">{item.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="border-b border-black">
        <div className="container max-w-5xl mx-auto py-16">
          <h2 className="text-3xl font-black uppercase mb-4">The Team</h2>
          <p className="text-gray-600 mb-12 max-w-2xl">
            Stablecoin Intelligence is built and maintained by a cross-disciplinary team with backgrounds spanning quantitative finance, blockchain engineering, FX trading, regulatory compliance, and financial journalism.
          </p>

          {/* Featured contributor */}
          <div className="border border-black p-8 mb-8" style={{ boxShadow: '6px 6px 0px #000' }}>
            <div className="flex flex-col md:flex-row md:items-start gap-6">
              <div className="flex-shrink-0">
                <div className="w-20 h-20 bg-[#00D26A] border border-black flex items-center justify-center text-3xl font-black text-black">
                  YN
                </div>
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-3 mb-1">
                  <h3 className="text-xl font-black uppercase">Your Name</h3>
                </div>
                <p className="text-sm text-gray-500 font-semibold uppercase tracking-wider mb-4">
                  Director &amp; Core Contributor, Stablecoin Intelligence
                </p>
                <p className="text-gray-700 leading-relaxed mb-3">
                  Replace this section with your own bio. Describe your background in digital assets, payments, or stablecoin infrastructure. Your role, expertise, and why you built this platform.
                </p>
                <p className="text-gray-700 leading-relaxed mb-3">
                  At Stablecoin Intelligence, this contributor serves as Director and Core Contributor, overseeing editorial direction, market intelligence strategy, and the platform's development roadmap.
                </p>
                <p className="text-gray-700 leading-relaxed">
                  Their research and analysis covers stablecoin regulation, cross-border payments, tokenization, and the macroeconomic forces reshaping global digital finance.
                </p>
              </div>
            </div>
          </div>

          {/* Collective team */}
          <div className="grid md:grid-cols-2 gap-6">
            {[
              {
                initials: 'ENG',
                title: 'Engineering Team',
                role: 'Blockchain & Backend Infrastructure',
                desc: 'Full-stack engineers and blockchain developers with experience across Ethereum, Solana, Tron, and EVM-compatible chains. Responsible for real-time data pipelines, stablecoin tracking infrastructure, and platform architecture.',
              },
              {
                initials: 'QNT',
                title: 'Quantitative Research',
                role: 'Market Data & Analytics',
                desc: 'Quantitative analysts with backgrounds in FX trading, derivatives, and digital asset markets. Responsible for market intelligence, peg stability analysis, and the data models underlying Stablecoin Intelligence\'s stablecoin coverage.',
              },
              {
                initials: 'EDI',
                title: 'Editorial & Research',
                role: 'News, Analysis & Intelligence',
                desc: 'Financial journalists and researchers covering stablecoin regulation, institutional adoption, payments infrastructure, and the macro forces shaping digital finance. All content is fact-checked and independently verified.',
              },
              {
                initials: 'REG',
                title: 'Regulatory Intelligence',
                role: 'Compliance & Policy Analysis',
                desc: 'Specialists in digital asset regulation across the US, EU, Asia, and emerging markets. Covering GENIUS Act, MiCA, DORA, and the evolving global framework for stablecoin issuance and digital payments.',
              },
            ].map((member) => (
              <div key={member.initials} className="border border-black p-6" style={{ boxShadow: '4px 4px 0px #000' }}>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-black text-white flex items-center justify-center text-xs font-black flex-shrink-0">
                    {member.initials}
                  </div>
                  <div>
                    <h3 className="font-black uppercase text-sm mb-0.5">{member.title}</h3>
                    <p className="text-xs text-[#00D26A] font-semibold uppercase tracking-wider mb-2">{member.role}</p>
                    <p className="text-sm text-gray-600 leading-relaxed">{member.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Editorial Standards */}
      <section className="border-b border-black bg-gray-50">
        <div className="container max-w-5xl mx-auto py-16">
          <h2 className="text-3xl font-black uppercase mb-4">Editorial Standards</h2>
          <p className="text-gray-600 mb-10 max-w-2xl">
            Stablecoin Intelligence operates under strict editorial standards designed for a professional financial audience. Our content is produced by subject-matter experts and held to the same standards of accuracy, independence, and transparency as institutional financial research.
          </p>
          <div className="grid md:grid-cols-2 gap-6">
            {[
              {
                title: 'Accuracy First',
                desc: 'Every claim is sourced and verified. We cite primary sources, on-chain data, regulatory filings, and official announcements. We correct errors promptly and transparently.',
              },
              {
                title: 'Editorial Independence',
                desc: 'Stablecoin Intelligence editorial content is produced independently of commercial relationships. No article is written, modified, or suppressed in exchange for payment or partnership.',
              },
              {
                title: 'Expert Authorship',
                desc: 'All analysis and research is produced by professionals with direct experience in the subject matter. We do not publish content from anonymous or unverified sources.',
              },
              {
                title: 'Transparency',
                desc: 'We disclose any material commercial interests relevant to our coverage. Readers should be aware of any relationships that may bear on our editorial output.',
              },
              {
                title: 'No Financial Advice',
                desc: 'Stablecoin Intelligence content is for informational purposes only. Nothing published on example.com constitutes financial, investment, legal, or tax advice. Always conduct your own research.',
              },
              {
                title: 'Data Integrity',
                desc: 'Market data is aggregated from on-chain sources, licensed market-data partners, and official issuer disclosures. Data is updated in real time and clearly timestamped.',
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-4">
                <div className="w-1 bg-[#00D26A] flex-shrink-0 mt-1" />
                <div>
                  <h3 className="font-black uppercase text-sm mb-1">{item.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact / CTA */}
      <section>
        <div className="container max-w-5xl mx-auto py-16">
          <h2 className="text-3xl font-black uppercase mb-4">Get in Touch</h2>
          <p className="text-gray-600 mb-8 max-w-xl">
            For press inquiries, editorial submissions, data partnerships, or institutional access, reach out via the links below.
          </p>
          <div className="flex flex-wrap gap-4">
            <a
              href="mailto:contact@example.com"
              className="inline-block border border-black px-6 py-3 font-black uppercase text-sm hover:bg-black hover:text-white transition-colors"
              style={{ boxShadow: '3px 3px 0px #000' }}
            >
              Contact Us →
            </a>
            <Link
              href="/news"
              className="inline-block border border-black px-6 py-3 font-black uppercase text-sm hover:bg-[#00D26A] hover:border-[#00D26A] transition-colors"
              style={{ boxShadow: '3px 3px 0px #000' }}
            >
              Read Our Latest Research
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}

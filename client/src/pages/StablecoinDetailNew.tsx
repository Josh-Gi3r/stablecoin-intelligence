import { lazy, Suspense, useEffect, useState } from 'react';
import { useRoute, Link } from 'wouter';
import { trpc } from '@/lib/trpc';
import { updateSEO, addStructuredData, getOrganizationSchema, getFAQSchema } from '@/lib/seo';
import { SAFETY_GRADE_META, methodologySummary } from '@shared/safety-score';
import { getRegionByCurrency } from '@shared/regions';
import { ArrowLeft, ExternalLink, Globe, FileText, Twitter, Send, TrendingUp, Shield, Building2, MapPin } from 'lucide-react';
import { useState as useReactState } from 'react';
import { DragRangeChart, type DragRangeSelection } from '@/components/stablecoin/DragRangeChart';
import { ReservesPanel } from '@/components/stablecoin/ReservesPanel';
import { SafetyPanel } from '@/components/stablecoin/SafetyPanel';
import { SwapCTA, UpstreamDisclosure } from '@/components/stablecoin/SwapCTA';
import { RegulatoryTimeline } from '@/components/stablecoin/RegulatoryTimeline';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import Header from '@/components/Header';

const TvChart = lazy(() => import('@/components/stablecoin/TvChart'));
const PegAlertButton = lazy(() => import('@/components/stablecoin/PegAlertButton'));

// ── Number formatting helpers ─────────────────────────────────────────────────

function fmtPrice(val: string | number | null | undefined): string {
  if (!val) return 'N/A';
  const n = parseFloat(String(val));
  if (isNaN(n)) return 'N/A';
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

function fmtLarge(val: string | number | null | undefined): string {
  if (!val) return 'N/A';
  const n = parseFloat(String(val));
  if (isNaN(n)) return 'N/A';
  if (n >= 1e12) return '$' + (n / 1e12).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'T';
  if (n >= 1e9)  return '$' + (n / 1e9).toLocaleString('en-US',  { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'B';
  if (n >= 1e6)  return '$' + (n / 1e6).toLocaleString('en-US',  { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'M';
  if (n >= 1e3)  return '$' + (n / 1e3).toLocaleString('en-US',  { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'K';
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtSupply(val: string | number | null | undefined): string {
  if (!val) return 'N/A';
  const n = parseFloat(String(val));
  if (isNaN(n)) return 'N/A';
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

// ── Parse license number into per-jurisdiction rows ───────────────────────────
// The DB stores a long semicolon/newline-separated string like:
//   "US licenses: Alabama — MTL-1234; France — EMI No. 5678; ..."
// We split it into an array of { jurisdiction, number } objects.
function parseLicenses(raw: string | null | undefined): { jurisdiction: string; number: string }[] {
  if (!raw) return [];
  // Split on semicolons, em-dashes, newlines, or "—"
  const entries = raw
    .split(/[;\n]/)
    .map(s => s.trim())
    .filter(Boolean);

  return entries.map(entry => {
    // Try to split on " — " or " - " or ": "
    const dashMatch = entry.match(/^(.+?)\s*[—–-]\s*(.+)$/);
    if (dashMatch) {
      return { jurisdiction: dashMatch[1].trim(), number: dashMatch[2].trim() };
    }
    const colonMatch = entry.match(/^(.+?):\s*(.+)$/);
    if (colonMatch) {
      return { jurisdiction: colonMatch[1].trim(), number: colonMatch[2].trim() };
    }
    return { jurisdiction: entry, number: '' };
  });
}

// ── Parse licensing authority into per-authority rows ─────────────────────────
function parseAuthorities(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[;,\n]/)
    .map(s => s.trim())
    .filter(Boolean);
}

export default function StablecoinDetailNew() {
  const [, params] = useRoute('/stablecoins/:ticker');
  const ticker = params?.ticker?.toUpperCase() || '';
  
  const [timeRange, setTimeRange] = useState<'7D' | '30D' | '90D' | '1Y'>('7D');
  const [chartSeries, setChartSeries] = useState<'price' | 'mcap' | 'volume' | 'pegdev'>('price');

  const { data: stablecoin, isLoading, error } = trpc.stablecoins.getByTicker.useQuery(
    { ticker },
    { enabled: !!ticker }
  );

  const days = timeRange === '7D' ? '7' : timeRange === '30D' ? '30' : timeRange === '1Y' ? '365' : '90';
  const { data: priceHistory, isLoading: priceHistoryLoading } = trpc.stablecoins.getPriceHistory.useQuery(
    { ticker, days: days as '7' | '30' | '90' | '365' },
    { enabled: !!ticker, refetchOnWindowFocus: false }
  );

  // Reserve composition for the hero panel. Refreshes hourly client-side;
  // the underlying snapshot is refreshed daily by the server scheduler.
  const { data: reservesData } = trpc.stablecoins.getReserves.useQuery(
    { ticker },
    { enabled: !!ticker, refetchInterval: 3600_000 }
  );
  // Stablecoin Intelligence's own safety grade — surfaced into the coin's structured data below so
  // AI answer engines + search can cite "Stablecoin Intelligence Safety: A" when asked "is X safe?".
  const { data: safetyData } = trpc.stablecoins.getSafetyScore.useQuery(
    { ticker },
    { enabled: !!ticker, staleTime: 30 * 60 * 1000 }
  );

  // Choose the active series. Peg deviation is computed client-side from prices.
  const seriesPoints: [number, number][] = (() => {
    if (!priceHistory) return [];
    if (chartSeries === 'price')   return priceHistory.prices ?? [];
    if (chartSeries === 'mcap')    return (priceHistory as any).marketCaps ?? [];
    if (chartSeries === 'volume')  return (priceHistory as any).volumes ?? [];
    if (chartSeries === 'pegdev') {
      const peg = 1;
      return (priceHistory.prices ?? []).map(([ts, p]) => [ts, (p - peg) * 10_000] as [number, number]);
    }
    return [];
  })();

  const chartData = seriesPoints.map(([timestamp, value]: [number, number]) => ({
    date: new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    price: value,
  }));

  useEffect(() => {
    if (!stablecoin) return;
    const canonical = `https://example.com/stablecoins/${(stablecoin.ticker || '').toLowerCase()}`;
    const description =
      stablecoin.description ||
      `Track ${stablecoin.name} stablecoin data, price history, regulatory compliance, reserves, audits, and blockchain contracts.`;
    updateSEO({
      title: `${stablecoin.name} (${stablecoin.ticker}) - Stablecoin Intelligence`,
      description,
      url: canonical,
    });

    // FAQ derived from DB fields already on the page.
    const peg = stablecoin.targetCurrency || 'USD';
    const issuer = stablecoin.issuer || 'its issuer';
    const reg = stablecoin.regulatoryStatus;
    const backing = stablecoin.backingType
      ? stablecoin.backingType.replace(/_BACKED/g, '').replace(/_/g, ' ').toLowerCase()
      : null;
    const chainCount = stablecoin.blockchains ? stablecoin.blockchains.split(',').length : 0;
    const faqs: { question: string; answer: string }[] = [
      {
        question: `Is ${stablecoin.name} regulated?`,
        answer: reg
          ? `${stablecoin.name} is issued by ${issuer} and operates under ${reg}.`
          : `${stablecoin.name} is issued by ${issuer}. Detailed regulatory status is shown on this page.`,
      },
      {
        question: `What chains does ${stablecoin.name} support?`,
        answer: chainCount > 0
          ? `${stablecoin.name} is deployed across ${chainCount} blockchain${chainCount === 1 ? '' : 's'} — see the Networks section on this page for the full list and contract addresses.`
          : `${stablecoin.name}'s deployed blockchains are listed on this page.`,
      },
      {
        question: `What is ${stablecoin.name} backed by?`,
        answer: backing
          ? `${stablecoin.name} is ${backing}-backed and pegged to ${peg}. Reserve composition, attestation cadence, and audit details appear above.`
          : `${stablecoin.name} is pegged to ${peg}. Reserve composition and audit details appear above.`,
      },
      {
        question: `Where can I earn yield on ${stablecoin.name}?`,
        answer: `Yield availability for ${stablecoin.name} varies by chain and protocol. Stablecoin Intelligence surfaces median APY across the major on-chain lending and money-market pools — see the yield row on the Stablecoins directory.`,
      },
      {
        question: `How does ${stablecoin.name} maintain its peg to ${peg}?`,
        answer: backing === 'fiat'
          ? `${stablecoin.name} maintains its 1:1 peg to ${peg} through full fiat reserves held by ${issuer}, with redemptions available at par.`
          : backing === 'crypto'
          ? `${stablecoin.name} maintains its peg to ${peg} through over-collateralised crypto reserves and a protocol-driven stabilisation mechanism.`
          : `${stablecoin.name}'s peg mechanism is described in the reserves and audit section above.`,
      },
    ];

    const safety = safetyData?.safety && safetyData.safety.overall != null && safetyData.safety.grade !== 'UNRATED'
      ? safetyData.safety
      : null;
    addStructuredData([
      {
        "@context": "https://schema.org",
        "@type": "FinancialProduct",
        "@id": canonical,
        name: stablecoin.name,
        alternateName: stablecoin.ticker,
        description,
        category: "Stablecoin",
        url: canonical,
        ...(stablecoin.imageUrl ? { image: stablecoin.imageUrl } : {}),
        ...(stablecoin.issuer ? { brand: { "@type": "Brand", name: stablecoin.issuer } } : {}),
        ...(stablecoin.price != null
          ? { offers: { "@type": "Offer", price: stablecoin.price, priceCurrency: "USD", availability: "https://schema.org/InStock", url: canonical } }
          : {}),
        additionalProperty: [
          ...(stablecoin.marketCap != null ? [{ "@type": "PropertyValue", name: "Market cap", value: stablecoin.marketCap, unitText: "USD" }] : []),
          ...(peg ? [{ "@type": "PropertyValue", name: "Peg", value: peg }] : []),
          ...(stablecoin.blockchains ? [{ "@type": "PropertyValue", name: "Blockchains", value: stablecoin.blockchains }] : []),
          ...(safety ? [
            { "@type": "PropertyValue", name: "Stablecoin Intelligence Safety grade", value: safety.grade },
            { "@type": "PropertyValue", name: "Stablecoin Intelligence Safety score", value: safety.overall, maxValue: 100 },
          ] : []),
        ],
        ...(safety ? {
          review: {
            "@type": "Review",
            author: { "@type": "Organization", name: "Stablecoin Intelligence", url: "https://example.com" },
            name: `Stablecoin Intelligence Safety grade ${safety.grade} — ${SAFETY_GRADE_META[safety.grade].label}`,
            reviewRating: {
              "@type": "Rating",
              ratingValue: safety.overall,
              bestRating: 100,
              worstRating: 0,
              alternateName: `${safety.grade} — ${SAFETY_GRADE_META[safety.grade].label}`,
            },
            reviewBody: methodologySummary(),
            url: "https://example.com/safety/methodology",
          },
        } : {}),
        publisher: { "@id": "https://example.com/#organization" },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://example.com" },
          { "@type": "ListItem", position: 2, name: "Stablecoins", item: "https://example.com/stablecoins" },
          { "@type": "ListItem", position: 3, name: stablecoin.name, item: canonical },
        ],
      },
      getFAQSchema(faqs),
      getOrganizationSchema(),
    ]);
  }, [stablecoin, safetyData]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="container pt-[53px] sm:pt-[53px]">
          <div className="animate-pulse space-y-8">
            <div className="h-12 w-48 bg-gray-200"></div>
            <div className="h-64 bg-gray-200"></div>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div className="h-96 bg-gray-200"></div>
              <div className="h-96 bg-gray-200"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !stablecoin) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="container pt-[53px] sm:pt-[53px]">
          <Link href="/stablecoins">
            <button className="mb-8 flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              <ArrowLeft size={16} />
              Back to Directory
            </button>
          </Link>
          <div className="border-2 border-black bg-white p-12 text-center shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h1 className="mb-4 font-mono text-2xl font-bold uppercase">Stablecoin Not Found</h1>
            <p className="text-gray-600">The stablecoin "{ticker}" could not be found.</p>
          </div>
        </div>
      </div>
    );
  }

  const hasCompliance = stablecoin.licenseType || stablecoin.licensingAuthority || stablecoin.entityType || stablecoin.corporateAddress || stablecoin.licenseNumber;
  const hasReserves   = stablecoin.bankingPartners || stablecoin.auditor || stablecoin.auditFrequency || stablecoin.redemptionTime;
  const hasSocial     = stablecoin.website || stablecoin.twitter || stablecoin.telegram;

  const licenses    = parseLicenses(stablecoin.licenseNumber);
  const authorities = parseAuthorities(stablecoin.licensingAuthority);

  // Determine licensed status using same logic as the list page
  const UNLICENSED_PATTERNS = [
    'none','not applicable','decentralized','no specific','no confirmed',
    'no license','no traditional','no central','no regulatory','no financial',
    'defi protocol','no issuer','not licensed','unregulated'
  ];
  const regStatus = (stablecoin.regulatoryStatus || '').trim();
  const regLower  = regStatus.toLowerCase();
  const isSandbox    = regLower.includes('sandbox') || regLower.includes('pilot');
  const isUnlicensed = !regStatus || UNLICENSED_PATTERNS.some(p => regLower.includes(p));
  const licenseLabel = isSandbox ? 'Sandbox / Pilot' : isUnlicensed ? 'Unlicensed' : 'Licensed';
  const licenseBg    = isSandbox ? 'bg-yellow-100 text-yellow-800 border-yellow-400'
                     : isUnlicensed ? 'bg-red-50 text-red-700 border-red-400'
                     : 'bg-[#00D26A]/10 text-green-800 border-[#00D26A]';

  return (
    <div className="min-h-screen bg-white">
      <Header />
      <div className="container pt-[53px] sm:pt-[53px] pb-20">

        {/* Back Button */}
        <Link href="/stablecoins">
          <button className="mb-8 flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
            <ArrowLeft size={16} />
            Back to Directory
          </button>
        </Link>

        {/* ── Header Card ──────────────────────────────────────────────────── */}
        <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <StablecoinLogo
                imageUrl={stablecoin.imageUrl}
                coingeckoId={stablecoin.coinGeckoId}
                name={stablecoin.name}
                ticker={stablecoin.ticker}
                size="lg"
                className="w-16 h-16 text-lg"
              />
              <div>
                <h1 className="font-mono text-4xl font-bold uppercase leading-tight">{stablecoin.name}</h1>
                <p className="font-mono text-lg text-gray-500 mt-1">{stablecoin.ticker}</p>
                {/* License badge */}
                <span className={`mt-2 inline-block border px-3 py-0.5 font-mono text-xs font-bold uppercase ${licenseBg}`}>
                  {licenseLabel}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {stablecoin.price && (
                <div className="font-mono text-4xl font-bold">{fmtPrice(stablecoin.price)}</div>
              )}
              {stablecoin.marketCap && (
                <div className="font-mono text-sm text-gray-500">
                  Market Cap: {fmtLarge(stablecoin.marketCap)}
                </div>
              )}
              {stablecoin.circulatingSupply && (
                <div className="font-mono text-xs text-gray-400">
                  Supply: {fmtSupply(stablecoin.circulatingSupply)}
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats — 4 cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="border border-black bg-white p-4">
              <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">24h Volume</div>
              <div className="font-mono text-base font-bold">{fmtLarge(stablecoin.volume24h)}</div>
            </div>
            <div className="border border-black bg-white p-4">
              <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Backing Type</div>
              <div className="font-mono text-base font-bold">
                {stablecoin.backingType?.replace('_BACKED', '').replace(/_/g, ' ') || 'N/A'}
              </div>
            </div>
            <div className="border border-black bg-white p-4">
              <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Peg Currency</div>
              <div className="font-mono text-base font-bold">{stablecoin.targetCurrency || 'N/A'}</div>
            </div>
            <div className="border border-black bg-white p-4">
              <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Networks</div>
              <div className="font-mono text-base font-bold">
                {stablecoin.blockchains ? stablecoin.blockchains.split(',').length : 0}
              </div>
            </div>
          </div>

          {/* Region cross-link — only when peg currency maps to a tracked SEA region */}
          {(() => {
            const region = getRegionByCurrency(stablecoin.targetCurrency);
            if (!region) return null;
            return (
              <div className="mt-4 border-l-4 border-[#00D26A] bg-gray-50 p-4">
                <div className="text-xs font-mono uppercase tracking-widest text-gray-600 mb-1">
                  Also tracked in
                </div>
                <Link
                  href={`/stablecoins/region/${region.slug}`}
                  className="text-base font-bold text-black hover:text-[#00D26A]"
                >
                  {region.name} stablecoins →
                </Link>
              </div>
            );
          })()}
        </div>

        {/* ── Regulatory / milestone timeline ───────────────────────────────── */}
        <RegulatoryTimeline ticker={stablecoin.ticker} />

        {/* ── upstream: conflict disclosure (affiliated coins) + swap CTA (supported) ─ */}
        <UpstreamDisclosure ticker={stablecoin.ticker} />
        <SwapCTA ticker={stablecoin.ticker} />

        {/* ── Safety Score (is it safe? — the headline answer) ─────────────── */}
        <div className="mb-8">
          <SafetyPanel ticker={stablecoin.ticker} />
        </div>

        {/* ── Reserves Live Pulse (hero panel, above the fold) ─────────────── */}
        <ReservesPanel
          ticker={stablecoin.ticker}
          snapshot={reservesData?.snapshot ?? null}
          reservesSyncedAt={reservesData?.reservesSyncedAt ?? null}
          coverageTickers={reservesData?.coverageTickers ?? null}
        />

        {/* ── Chart ────────────────────────────────────────────────────────── */}
        <div className="mb-8 border-2 border-black bg-white p-4 sm:p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          <div className="mb-4 flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-mono text-2xl font-bold uppercase">
              {chartSeries === 'price'  ? 'Price' :
               chartSeries === 'mcap'   ? 'Market Cap' :
               chartSeries === 'volume' ? '24h Volume' :
                                          'Peg Deviation'}
            </h2>
            <div className="flex items-center gap-2">
              <Suspense fallback={null}>
                <PegAlertButton ticker={ticker} />
              </Suspense>
              {(['7D', '30D', '90D', '1Y'] as const).map((range) => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`border-2 border-black px-3 py-1.5 font-mono text-xs font-bold uppercase transition-all ${
                    timeRange === range
                      ? 'bg-[#00D26A] text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
                      : 'bg-white text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>
          {/* Series tabs */}
          <div className="mb-4 flex flex-wrap gap-1.5 border-b border-gray-200 pb-2">
            {([
              { id: 'price',  label: 'Price' },
              { id: 'mcap',   label: 'Mcap' },
              { id: 'volume', label: 'Volume' },
              { id: 'pegdev', label: 'Peg dev' },
            ] as const).map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartSeries(opt.id)}
                className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition border ${
                  chartSeries === opt.id
                    ? 'border-black bg-black text-white'
                    : 'border-gray-300 bg-white text-gray-700 hover:border-black'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="h-72 border border-black bg-white p-1">
            {!stablecoin.coinGeckoId ? (
              <div className="flex h-full items-center justify-center text-center text-gray-400">
                <div>
                  <TrendingUp size={40} className="mx-auto mb-3" />
                  <p className="font-mono text-sm">Price data not available</p>
                </div>
              </div>
            ) : priceHistoryLoading ? (
              <div className="flex h-full items-center justify-center text-gray-400">
                <p className="font-mono text-sm">Loading…</p>
              </div>
            ) : !priceHistory || seriesPoints.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-gray-400">
                <div>
                  <TrendingUp size={40} className="mx-auto mb-3" />
                  <p className="font-mono text-sm">
                    No {chartSeries === 'price' ? 'data' : chartSeries === 'pegdev' ? 'peg-deviation data' : chartSeries} for {timeRange}
                  </p>
                </div>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center text-gray-400">
                    <p className="font-mono text-sm">Loading…</p>
                  </div>
                }
              >
                <TvChart data={seriesPoints} series={chartSeries} />
              </Suspense>
            )}
          </div>
        </div>

        {/* Custom range explorer, drag across the mini chart to pick a window. */}
        {priceHistory && priceHistory.prices.length > 5 && (
          <CustomRangePanel history={priceHistory.prices} />
        )}

        {/* ── About ────────────────────────────────────────────────────────── */}
        {stablecoin.description && (
          <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="mb-4 font-mono text-2xl font-bold uppercase">About</h2>
            <p className="leading-relaxed text-gray-700">{stablecoin.description}</p>
          </div>
        )}

        {/* ── Corporate & Compliance ────────────────────────────────────────── */}
        {hasCompliance && (
          <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="mb-6 font-mono text-2xl font-bold uppercase flex items-center gap-3">
              <Shield size={20} />
              Corporate &amp; Compliance
            </h2>

            {/* Top row: entity + license type */}
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stablecoin.entityType && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Entity</div>
                  <div className="font-mono text-sm font-semibold">{stablecoin.entityType}</div>
                </div>
              )}
              {stablecoin.licenseType && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">License Type</div>
                  <div className="font-mono text-sm font-semibold">{stablecoin.licenseType}</div>
                </div>
              )}
              {stablecoin.corporateAddress && (
                <div className="border border-black p-4 flex gap-3">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-gray-400" />
                  <div>
                    <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Registered Address</div>
                    <div className="font-mono text-sm">{stablecoin.corporateAddress}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Licensing Authorities — one pill per authority */}
            {authorities.length > 0 && (
              <div className="mb-6">
                <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">
                  Licensed By
                </div>
                <div className="flex flex-wrap gap-2">
                  {authorities.map((auth, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 border border-black bg-[#00D26A]/10 px-3 py-1.5 font-mono text-xs font-semibold text-green-900"
                    >
                      <Building2 size={11} />
                      {auth}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* License Numbers — table if multiple, single value if one */}
            {licenses.length > 0 && (
              <div>
                <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">
                  License Numbers ({licenses.length})
                </div>
                {licenses.length === 1 ? (
                  <div className="border border-black p-4 font-mono text-sm">
                    {licenses[0].jurisdiction && <span className="font-bold">{licenses[0].jurisdiction}: </span>}
                    {licenses[0].number}
                  </div>
                ) : (
                  <div className="border border-black overflow-hidden">
                    <div className="max-h-72 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-black text-white">
                          <tr>
                            <th className="px-4 py-2 text-left font-mono text-[10px] uppercase tracking-widest">Jurisdiction</th>
                            <th className="px-4 py-2 text-left font-mono text-[10px] uppercase tracking-widest">License Number</th>
                          </tr>
                        </thead>
                        <tbody>
                          {licenses.map((lic, i) => (
                            <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                              <td className="px-4 py-2 font-mono text-xs font-semibold text-gray-800 border-b border-gray-100">
                                {lic.jurisdiction || '—'}
                              </td>
                              <td className="px-4 py-2 font-mono text-xs text-gray-600 border-b border-gray-100">
                                {lic.number || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Reserves & Audit ─────────────────────────────────────────────── */}
        {hasReserves && (
          <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="mb-6 font-mono text-2xl font-bold uppercase">Reserves &amp; Audit</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stablecoin.bankingPartners && (
                <div className="border border-black p-4 lg:col-span-2">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Banking Partners</div>
                  <div className="font-mono text-sm">{stablecoin.bankingPartners}</div>
                </div>
              )}
              {stablecoin.auditor && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Auditor</div>
                  <div className="font-mono text-sm font-semibold">{stablecoin.auditor}</div>
                </div>
              )}
              {stablecoin.auditFrequency && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Audit Frequency</div>
                  <div className="font-mono text-sm font-semibold">{stablecoin.auditFrequency}</div>
                </div>
              )}
              {stablecoin.redemptionTime && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Redemption Time</div>
                  <div className="font-mono text-sm font-semibold">{stablecoin.redemptionTime}</div>
                </div>
              )}
              {stablecoin.insuranceCoverage && (
                <div className="border border-black p-4">
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-500">Insurance</div>
                  <div className="font-mono text-sm">{stablecoin.insuranceCoverage}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Blockchain Contracts ─────────────────────────────────────────── */}
        {stablecoin.blockchains && (
          <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="mb-6 font-mono text-2xl font-bold uppercase">Blockchain Contracts</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stablecoin.blockchains.split(',').map((chain) => {
                const chainName = chain.trim();
                const contractEntry = (stablecoin.contractAddresses || []).find(
                  (c: { chain: string; address: string }) =>
                    c.chain.toLowerCase() === chainName.toLowerCase()
                );
                return (
                  <div key={chainName} className="border border-black bg-white p-4">
                    <div className="mb-2 font-mono text-xs font-bold uppercase text-gray-700">{chainName}</div>
                    {contractEntry ? (
                      <div className="break-all font-mono text-xs text-gray-600">{contractEntry.address}</div>
                    ) : (
                      <div className="font-mono text-xs text-gray-400">Address not available</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Links & Resources ────────────────────────────────────────────── */}
        {hasSocial && (
          <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="mb-6 font-mono text-2xl font-bold uppercase">Links &amp; Resources</h2>
            <div className="flex flex-wrap gap-4">
              {stablecoin.website && (
                <a href={stablecoin.website} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <Globe size={16} /> Website <ExternalLink size={14} />
                </a>
              )}
              {stablecoin.whitepaper && (
                <a href={stablecoin.whitepaper} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <FileText size={16} /> Whitepaper <ExternalLink size={14} />
                </a>
              )}
              {stablecoin.twitter && (
                <a href={stablecoin.twitter} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <Twitter size={16} /> Twitter <ExternalLink size={14} />
                </a>
              )}
              {stablecoin.telegram && (
                <a href={stablecoin.telegram} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 border-2 border-black bg-white px-6 py-3 font-mono text-sm font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <Send size={16} /> Telegram <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function CustomRangePanel({ history }: { history: Array<[number, number]> }) {
  const [sel, setSel] = useReactState<DragRangeSelection | null>(null);
  const points = history.map(([time, price]) => ({ time, price }));

  const fmtDate = (ts: number) =>
    new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <div className="mt-6 border border-black bg-white p-4">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div>
          <div className="text-[10px] font-bold tracking-widest uppercase text-gray-500">Custom range</div>
          <h3 className="text-lg font-bold">Drag to pick a window</h3>
        </div>
        {sel ? (
          <div className="flex items-center gap-4 text-xs font-mono">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-gray-500">Window</div>
              <div className="font-bold">{fmtDate(sel.startTime)} to {fmtDate(sel.endTime)}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-gray-500">Move</div>
              <div className={`font-bold ${sel.pctChange >= 0 ? "text-[#00D26A]" : "text-red-600"}`}>
                {sel.pctChange >= 0 ? "+" : ""}{sel.pctChange.toFixed(3)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-gray-500">Range</div>
              <div className="font-bold">${sel.minPrice.toFixed(4)} to ${sel.maxPrice.toFixed(4)}</div>
            </div>
          </div>
        ) : (
          <div className="text-[11px] uppercase tracking-widest text-gray-500">
            Drag across the chart below to inspect any window
          </div>
        )}
      </div>
      <DragRangeChart data={points} onRangeSelected={setSel} />
    </div>
  );
}

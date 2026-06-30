import { useEffect, useMemo } from 'react';
import { useRoute, Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import Header from '@/components/Header';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { trpc } from '@/lib/trpc';
import {
  updateSEO,
  addStructuredData,
  getOrganizationSchema,
  getBreadcrumbSchema,
  getFAQSchema,
  getCollectionPageSchema,
} from '@/lib/seo';

function fmtPrice(n: number | null | undefined): string {
  if (n == null || !isFinite(n) || n === 0) return '—';
  if (n < 1) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function fmtLarge(n: number | null | undefined): string {
  if (n == null || !isFinite(n) || n === 0) return '—';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function CompareSpark({ values, positive }: { values: number[]; positive: boolean }) {
  if (!values.length) return <div className="h-20 bg-gray-50" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / range) * 100}`)
    .join(' ');
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-20 w-full">
      <polyline
        points={points}
        fill="none"
        stroke={positive ? '#00D26A' : '#DC2626'}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export default function Compare() {
  const [, params] = useRoute('/vs/:tickers');
  const tickers = useMemo(() => {
    const raw = params?.tickers ?? '';
    return raw
      .split(/-vs-|-/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 4);
  }, [params?.tickers]);

  useEffect(() => {
    if (tickers.length === 0) return;
    const canonical = `https://example.com/vs/${tickers.map((t) => t.toLowerCase()).join('-')}`;
    const name = `${tickers.join(' vs ')} Stablecoin Comparison`;
    const description = `Side-by-side comparison of ${tickers.join(', ')} stablecoins — price, market cap, peg deviation, reserves, regulator and chain coverage.`;
    updateSEO({
      title: `${tickers.join(' vs ')} — Stablecoin Comparison | Stablecoin Intelligence`,
      description,
      keywords: `${tickers.join(', ')}, stablecoin comparison, ${tickers[0]} vs ${tickers[1] ?? ''}`,
      url: canonical,
      type: 'website',
    });
    const pairFaqs: { question: string; answer: string }[] = [];
    if (tickers.length >= 2) {
      pairFaqs.push({
        question: `How does ${tickers[0]} differ from ${tickers[1]}?`,
        answer: `${tickers[0]} and ${tickers[1]} are both dollar-pegged stablecoins but differ in issuer, reserves, regulatory regime, and chain coverage. Stablecoin Intelligence surfaces each of these dimensions side-by-side so you can compare directly.`,
      });
      pairFaqs.push({
        question: `Which is more liquid, ${tickers[0]} or ${tickers[1]}?`,
        answer: `Liquidity varies by chain and venue. The comparison table above shows 24h volume and market capitalisation for each. Higher market cap and volume generally indicate deeper liquidity, but on-chain depth also depends on DEX pool TVL and CEX order book size.`,
      });
    }
    pairFaqs.push({
      question: `Are these stablecoins regulated?`,
      answer: `Regulatory status varies by issuer. The table above shows licence type, regulator, and audit cadence for each token. USD-pegged stablecoins from Circle, Paxos, and Ripple are regulated under the U.S. GENIUS Act PPSI framework; others may operate under offshore licensing.`,
    });
    addStructuredData([
      getCollectionPageSchema({ name, description, url: canonical }),
      getFAQSchema(pairFaqs),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'Stablecoins', url: 'https://example.com/stablecoins' },
        { name: tickers.join(' vs '), url: canonical },
      ]),
      getOrganizationSchema(),
    ]);
  }, [tickers]);

  // Call exactly 4 hooks every render (tickers is capped at 4) so hook order is
  // stable — mapping over a variable-length array violates rules-of-hooks and
  // crashes the page when the ticker count changes.
  const q0 = trpc.stablecoins.getByTicker.useQuery({ ticker: tickers[0] ?? '' }, { enabled: !!tickers[0] });
  const q1 = trpc.stablecoins.getByTicker.useQuery({ ticker: tickers[1] ?? '' }, { enabled: !!tickers[1] });
  const q2 = trpc.stablecoins.getByTicker.useQuery({ ticker: tickers[2] ?? '' }, { enabled: !!tickers[2] });
  const q3 = trpc.stablecoins.getByTicker.useQuery({ ticker: tickers[3] ?? '' }, { enabled: !!tickers[3] });
  const queries = [q0, q1, q2, q3].slice(0, tickers.length);

  const { data: sparkBatch } = trpc.stablecoins.getSparklineBatch.useQuery(
    { tickers },
    { enabled: tickers.length > 0, staleTime: 5 * 60 * 1000 },
  );

  const coins = queries.map((q) => q.data).filter(Boolean);
  const loading = queries.some((q) => q.isLoading);
  const errored = queries.some((q) => q.isError);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-emerald-50/30">
      <Header />

      <main className="container py-10 space-y-8">
        <div>
          <Link
            href="/stablecoins"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-gray-600 hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to stablecoins
          </Link>
          <h1 className="mt-2 text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight">
            {tickers.length === 0 ? (
              <span className="text-gray-400">No coins selected</span>
            ) : (
              <>
                {tickers.map((t, i) => (
                  <span key={t}>
                    <span className={i % 2 === 0 ? 'text-black' : 'text-[#00D26A]'}>{t}</span>
                    {i < tickers.length - 1 && <span className="text-gray-400"> vs </span>}
                  </span>
                ))}
              </>
            )}
          </h1>
          <p className="mt-2 text-sm text-gray-600 max-w-xl">
            Side-by-side stablecoin comparison. Pulls live prices, market cap, peg deviation,
            backing type, issuer, license status, and 7-day price action.
          </p>
        </div>

        {loading ? (
          <div className="font-mono text-sm text-gray-500">Loading…</div>
        ) : errored && coins.length === 0 ? (
          <div className="border-2 border-black bg-white p-8 text-center">
            <p className="font-mono text-sm text-gray-600 uppercase tracking-wider mb-4">
              Couldn't load these coins.
            </p>
            <button
              type="button"
              onClick={() => queries.forEach((q) => q.refetch())}
              className="text-xs font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-[#00D26A] hover:text-white transition px-4 py-2"
            >
              Try again
            </button>
          </div>
        ) : coins.length === 0 ? (
          <div className="border-2 border-black bg-white p-8 text-center">
            <p className="font-mono text-sm text-gray-600 uppercase tracking-wider">
              Couldn't find these tickers. Check the URL.
            </p>
          </div>
        ) : (
          <>
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: `repeat(${Math.min(coins.length, 4)}, minmax(0, 1fr))`,
              }}
            >
              {coins.map((c: any) => {
                const delta = parseFloat(c.priceChangePercentage24h || '0') || 0;
                const positive = delta >= 0;
                const series = sparkBatch?.[String(c.ticker).toUpperCase()] ?? [];
                const price = parseFloat(c.price || '0') || 0;
                const peg = 1;
                const pegBps = Math.abs(price - peg) * 10000;
                return (
                  <div
                    key={c.id ?? c.ticker}
                    className="border-2 border-black bg-white p-4 shadow-[4px_4px_0_0_rgba(0,0,0,1)] space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <StablecoinLogo
                        imageUrl={c.imageUrl}
                        name={c.name}
                        ticker={c.ticker}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-base leading-tight truncate">{c.ticker}</div>
                        <div className="font-mono text-[11px] text-gray-500 truncate">{c.name}</div>
                      </div>
                    </div>
                    <CompareSpark values={series} positive={positive} />
                    <dl className="text-sm space-y-1">
                      <Row label="Price" value={fmtPrice(price)} />
                      <Row label="24h" value={fmtPct(delta)} tone={positive ? 'up' : 'down'} />
                      <Row label="Market cap" value={fmtLarge(parseFloat(c.marketCap || '0'))} />
                      <Row label="24h volume" value={fmtLarge(parseFloat(c.volume24h || '0'))} />
                      <Row label="Peg dev" value={`${pegBps.toFixed(0)} bps`} />
                      <Row label="Backing" value={c.backingType ?? '—'} />
                      <Row label="Issuer" value={c.issuer ?? '—'} />
                      <Row label="Peg" value={c.targetCurrency ?? 'USD'} />
                      <Row
                        label="License"
                        value={
                          c.regulatoryStatus && c.regulatoryStatus.length > 0
                            ? c.regulatoryStatus
                            : 'Unlicensed'
                        }
                      />
                    </dl>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'up' | 'down';
}) {
  const toneClass =
    tone === 'up' ? 'text-emerald-600' : tone === 'down' ? 'text-red-600' : 'text-gray-900';
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-gray-100 pb-1">
      <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">{label}</dt>
      <dd className={`font-mono text-xs ${toneClass} truncate`}>{value}</dd>
    </div>
  );
}

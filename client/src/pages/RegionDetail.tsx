import { useEffect, useMemo } from 'react';
import { useRoute, Link } from 'wouter';
import { ArrowLeft, ExternalLink, BookOpen } from 'lucide-react';
import Header from '@/components/Header';
import { trpc } from '@/lib/trpc';
import {
  updateSEO,
  addStructuredData,
  getOrganizationSchema,
  getBreadcrumbSchema,
  getFAQSchema,
  getCollectionPageSchema,
} from '@/lib/seo';
import FAQAccordion from '@/components/FAQAccordion';
import { StablecoinCardGrid, type CardCoin } from '@/components/stablecoin/StablecoinCardGrid';
import { useWatchlist } from '@/lib/watchlist';
import { getRegionBySlug, type RegionConfig } from '@shared/regions';

const ASIA_CURRENCIES = new Set([
  'JPY', 'CNY', 'SGD', 'IDR', 'MYR', 'PHP', 'INR', 'THB', 'KRW', 'HKD', 'AED', 'VND', 'TWD',
]);

function deriveCurrencyFromTicker(ticker: string): string {
  const t = (ticker || '').toUpperCase();
  if (['USDT','USDC','DAI','BUSD','TUSD','USDP','GUSD','USDD','FRAX','LUSD',
       'SUSD','MIM','DOLA','PYUSD','FDUSD','USDS','CUSD','USD1','AUSD','BUIDL',
       'CASH','FIUSD','JPMD','MEGAUSD','MOVEUSD','MUSD','PUSD','USD0','USDG',
       'USDH','USDPT','USDTB','USX','XUSD','RLUSD','USDAI','TNUSD'].includes(t)) return 'USD';
  if (['XSGD','TNSGD'].includes(t)) return 'SGD';
  if (['XIDR','IDRX','IDRT','BIDR'].includes(t)) return 'IDR';
  if (t === 'MYRC') return 'MYR';
  if (['PHPC','PHPX'].includes(t)) return 'PHP';
  if (t === 'VNDC' || t === 'VNDT') return 'VND';
  if (['EURC','VEUR','EURT','TNEUR','EURS','AGEUR','CEUR'].includes(t)) return 'EUR';
  if (['JPYC','GYEN'].includes(t)) return 'JPY';
  if (['CADC','QCAD'].includes(t)) return 'CAD';
  if (['VCHF','CCHF'].includes(t)) return 'CHF';
  if (['VGBP','TGBP','GBPA','GBPT'].includes(t)) return 'GBP';
  if (['AUDD','AUDF'].includes(t)) return 'AUD';
  if (t === 'TRYB') return 'TRY';
  if (t === 'CNGN') return 'NGN';
  if (['NZDD','NZDS'].includes(t)) return 'NZD';
  if (['ZARP','ZARU'].includes(t)) return 'ZAR';
  if (['MXNT','MXNB'].includes(t)) return 'MXN';
  if (t === 'CNHT') return 'CNY';
  if (['BRZ','BRLA','CREAL'].includes(t)) return 'BRL';
  if (t === 'ARZ') return 'ARS';
  if (t === 'HKDR') return 'HKD';
  if (['TINR','ARC'].includes(t)) return 'INR';
  if (['THBK','THBT'].includes(t)) return 'THB';
  if (['KRWO','KRWIN','KRW1'].includes(t)) return 'KRW';
  if (t === 'ZANDAED') return 'AED';
  if (t === 'A7A5') return 'RUB';
  return t.length >= 3 ? t.slice(0, 3) : t;
}

function cleanPegCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^pegged/i.test(s)) return s.slice(6).toUpperCase() || null;
  return s.toUpperCase() || null;
}

function mapToCardCoin(raw: any): CardCoin & { currency: string } {
  const currency =
    cleanPegCurrency(raw.targetCurrency ?? raw.pegCurrency) ||
    deriveCurrencyFromTicker(raw.ticker);
  const coinGeckoId =
    raw.coinGeckoId || raw.coingeckoId || (raw.ticker || '').toLowerCase();
  let imageUrl = raw.imageUrl || null;
  if (!imageUrl && raw.coinGeckoId) {
    imageUrl = `https://assets.coingecko.com/coins/images/small/${raw.coinGeckoId}.png`;
  }
  return {
    id: raw.id,
    name: raw.name,
    ticker: raw.ticker,
    slug: coinGeckoId,
    imageUrl,
    price: parseFloat(raw.price || '0') || 0,
    marketCap: parseFloat(raw.marketCap || '0') || 0,
    priceChangePercentage24h:
      Number(raw.priceChangePercentage24h ?? raw.change24h ?? 0) || 0,
    backingType: raw.backingType || null,
    currency,
  };
}

export default function RegionDetail() {
  const [, params] = useRoute<{ slug: string }>('/stablecoins/region/:slug');
  const slug = params?.slug || '';
  const region: RegionConfig | undefined = useMemo(() => getRegionBySlug(slug), [slug]);

  const { data: marketData, isLoading } = trpc.stablecoins.marketData.useQuery(
    { sortBy: 'marketCap', sortOrder: 'desc', page: 1, limit: 500 },
    { enabled: !!region, staleTime: 60_000, refetchInterval: 120_000 },
  );

  const { data: yieldsByTicker } = trpc.stablecoins.getYields.useQuery(undefined, {
    enabled: !!region,
    staleTime: 30 * 60 * 1000,
  });

  const watchlistApi = useWatchlist();

  const coins = useMemo(() => {
    if (!region || !marketData?.stablecoins) return { local: [], asia: [] as (CardCoin & { currency: string })[] };
    const mapped = marketData.stablecoins.map(mapToCardCoin);
    const local = mapped.filter((c) => c.currency === region.localCurrency);
    const asia = mapped.filter((c) => ASIA_CURRENCIES.has(c.currency));
    return { local, asia };
  }, [marketData, region]);

  const displayCoins: CardCoin[] = useMemo(() => {
    if (!region) return [];
    return (coins.local.length >= 5 ? coins.local : coins.asia).slice(0, 60);
  }, [coins, region]);

  const fallbackToAsia = !!region && coins.local.length < 5;

  useEffect(() => {
    if (!region) return;
    const canonical = `https://example.com/stablecoins/region/${region.slug}`;
    const title = `${region.name} Stablecoins — Live prices, ${region.regulator.abbr} regulators & corridors | Stablecoin Intelligence`;
    const description = `Live prices and ${region.regulator.abbr} regulatory status for stablecoins relevant to ${region.name}. ${region.localCurrency}-pegged tokens, licensed issuers, and remittance corridors.`;

    updateSEO({
      title,
      description,
      url: canonical,
      type: 'website',
      keywords: `${region.name} stablecoins, ${region.regulator.abbr} stablecoin, ${region.localCurrency} stablecoin, ${region.name} crypto regulation`,
    });

    addStructuredData([
      getCollectionPageSchema({
        name: `${region.name} Stablecoins`,
        description,
        url: canonical,
      }),
      getFAQSchema(region.faqs),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'Stablecoins', url: 'https://example.com/stablecoins' },
        { name: region.name, url: canonical },
      ]),
      getOrganizationSchema(),
    ]);

    // hreflang link
    const HREF_ID = 'stablecoinintel-hreflang-region';
    document.querySelectorAll(`link[data-hreflang="${HREF_ID}"]`).forEach((el) => el.remove());
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = region.hreflang;
    link.href = canonical;
    link.setAttribute('data-hreflang', HREF_ID);
    document.head.appendChild(link);
  }, [region]);

  if (!region) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="container pt-32 pb-16">
          <h1 className="text-3xl font-bold mb-4">Region not found</h1>
          <p className="text-gray-600 mb-8">We don't have a landing page for that region yet.</p>
          <Link href="/stablecoins">
            <button className="px-6 py-3 bg-black text-white border border-black font-semibold hover:bg-gray-800">
              Browse all stablecoins
            </button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />

      {/* Breadcrumbs */}
      <nav className="pt-16 sm:pt-28 md:pt-32 pb-3 border-b border-black">
        <div className="container">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Link href="/" className="hover:text-black">Home</Link>
            <span>/</span>
            <Link href="/stablecoins" className="hover:text-black">Stablecoins</Link>
            <span>/</span>
            <span className="text-black font-semibold">{region.name}</span>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="py-12 sm:py-16 border-b border-black">
        <div className="container">
          <div className="max-w-4xl">
            <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-[#00D26A] mb-3">
              {region.hero.eyebrow}
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold mb-4">
              {region.hero.title}
            </h1>
            <p className="text-lg sm:text-xl text-gray-700 leading-relaxed mb-6">
              {region.hero.subtitle}
            </p>
            <p className="text-base text-gray-600 leading-relaxed">{region.intro}</p>
          </div>
        </div>
      </section>

      {/* Coin grid */}
      <section className="py-10 sm:py-14 border-b border-black">
        <div className="container">
          <div className="flex items-end justify-between mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold">
                {fallbackToAsia ? 'Asia-pegged stablecoins' : `${region.localCurrency}-pegged and ${region.name}-relevant stablecoins`}
              </h2>
              {fallbackToAsia && (
                <p className="text-sm text-gray-600 mt-1">
                  We track no {region.localCurrency} stablecoins above our minimum coverage threshold today —
                  showing Asia-pegged tokens instead.
                </p>
              )}
            </div>
            <Link href="/stablecoins" className="hidden sm:inline-flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-gray-700 hover:text-black">
              All stablecoins <ArrowLeft className="w-4 h-4 rotate-180" />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="border-2 border-black bg-gray-50 h-40 animate-pulse" />
              ))}
            </div>
          ) : (
            <StablecoinCardGrid
              coins={displayCoins}
              yieldsByTicker={(yieldsByTicker ?? {}) as Record<string, any>}
              watchlistHas={(id) => watchlistApi.has(id)}
              onToggleWatchlist={(id) => watchlistApi.toggle(id)}
            />
          )}
        </div>
      </section>

      {/* Regulator card */}
      <section className="py-10 sm:py-14 border-b border-black">
        <div className="container">
          <div className="max-w-4xl">
            <div className="text-xs font-mono uppercase tracking-widest text-gray-600 mb-2">Regulator</div>
            <h2 className="text-2xl sm:text-3xl font-bold mb-4">
              {region.regulator.fullName} <span className="text-[#00D26A]">({region.regulator.abbr})</span>
            </h2>
            <div className="border-2 border-black bg-gray-50 p-6 sm:p-8">
              <p className="text-base text-gray-700 leading-relaxed mb-4">
                <strong className="font-semibold text-black">Framework: </strong>
                {region.regulator.licensingFramework}
              </p>
              <a
                href={region.regulator.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-black hover:text-[#00D26A]"
              >
                Visit {region.regulator.abbr} website
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-10 sm:py-14 border-b border-black">
        <div className="container">
          <div className="max-w-4xl">
            <h2 className="text-2xl sm:text-3xl font-bold mb-6">Frequently asked questions</h2>
            <FAQAccordion items={region.faqs} />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-12 sm:py-16">
        <div className="container">
          <div className="max-w-4xl">
            <div className="border-2 border-black bg-white p-6 sm:p-10 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
              <div className="flex items-start gap-4 mb-4">
                <BookOpen className="w-6 h-6 sm:w-8 sm:h-8 flex-shrink-0 mt-1" />
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-gray-600 mb-1">
                    Deep dive
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold">
                    Read our full {region.regulator.abbr} regulatory briefing
                  </h3>
                </div>
              </div>
              <p className="text-gray-700 leading-relaxed mb-6">
                Licensing, capital requirements, AML/CFT controls, what every issuer needs to know about
                operating in {region.name}.
              </p>
              <Link href={`/knowledge/databank/${region.relatedKnowledgeSlug}`}>
                <button className="px-6 py-3 bg-black text-white border-2 border-black font-semibold hover:bg-gray-800 transition">
                  Read the briefing →
                </button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

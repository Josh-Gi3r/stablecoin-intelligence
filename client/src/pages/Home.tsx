import React, { useState, useEffect, useRef, useMemo } from 'react';
import { StablecoinLogo } from '@/components/StablecoinLogo';
import { ArrowRight, TrendingUp, Zap, Shield, ShieldCheck, Coins, Newspaper, BookOpen, ChevronRight, ChevronLeft, Info, Check, Clock } from 'lucide-react';
import { UPSTREAM_SITE_URL } from '@shared/upstream-supported';
import { Badge } from '@/components/ui/badge';
import { Link, useLocation } from 'wouter';
import { updateSEO, addStructuredData, getOrganizationSchema, getWebSiteSchema } from '@/lib/seo';
import { trpc } from '@/lib/trpc';
import { posterFor } from '@/lib/articleMedia';
import { imgResized } from '@/lib/img';
import { dailyShuffle } from '@/lib/articleSelection';
import { keepPreviousData } from '@tanstack/react-query';
import Header from '@/components/Header';
import { StablecoinTicker } from '@/components/StablecoinTicker';
import { BreakingNewsTicker } from '@/components/BreakingNewsTicker';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { TICKER_SCROLL_SPEED, TICKER_SCROLL_INTERVAL, TICKER_SCROLL_RESET } from '@/constants/animations';
import { cleanArticleContent, getCleanExcerpt } from '@/lib/articleUtils';
import { ClipsRail } from '@/components/home/ClipsRail';
import { TopVoicesStrip } from '@/components/home/TopVoicesStrip';
import { IndicesStrip } from '@/components/home/IndicesStrip';
import { MiniDirectory } from '@/components/home/MiniDirectory';
import { EditorialHero } from '@/components/home/EditorialHero';
import { PulseStrip } from '@/components/home/PulseStrip';
import { SafetyScoresSection } from '@/components/home/SafetyScoresSection';

function formatDate(date: Date | string | null): string {
  if (!date) return 'Recent';
  const d = new Date(date);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// News Card — matches the News page branding exactly
const NewsCard = ({ title, excerpt, category, time, featured, image }: { title: string; excerpt?: string; category?: string; time: string; featured?: boolean; image: string }) => (
  <div className={`group bg-white rounded-none overflow-hidden border border-black/10 transition-all hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] cursor-pointer h-full flex flex-col`}>
    {image && (
      <div className={`relative overflow-hidden ${
        featured
          ? 'h-[320px] sm:h-[400px] flex-shrink-0'  /* Fixed height — not aspect-ratio — prevents balloon effect */
          : 'flex-1 min-h-[160px]'  /* Grows to fill stretched secondary cards so bottoms align with the hero */
      }`}>
        <img src={image} alt={title} className="absolute inset-0 w-full h-full object-cover group-hover:scale-103 transition-transform duration-500" loading={featured ? 'eager' : 'lazy'} fetchPriority={featured ? 'high' : 'auto'} width={800} height={450} decoding="async" onError={(e) => { const el = e.currentTarget.parentElement; if (el) el.style.display = 'none'; }} />
        {featured && (
          <span className="absolute top-3 left-3 bg-[#00D26A] text-black text-[10px] font-bold px-2 py-0.5 tracking-wider">
            FEATURED
          </span>
        )}
      </div>
    )}
    <div className={`flex flex-col ${featured ? 'flex-1 p-5' : 'p-3'}`}>
      {category && (
        <span className={`inline-block w-fit mb-2 bg-black/5 text-black/70 font-semibold tracking-wider uppercase ${featured ? 'text-[10px] px-2 py-0.5' : 'text-[9px] px-1.5 py-0.5'}`}>
          {category}
        </span>
      )}
      <h3 className={`font-bold leading-snug group-hover:text-[#00D26A] transition-colors ${featured ? 'text-xl sm:text-2xl mb-3' : 'text-sm mb-2 line-clamp-2'}`}>{title}</h3>
      {excerpt && (
        <p className={`text-gray-500 leading-relaxed line-clamp-3 mb-4 ${featured ? 'text-sm' : 'text-xs'}`}>{excerpt}</p>
      )}
      <div className="mt-auto flex items-center justify-between pt-3 border-t border-gray-100">
        <div className="flex items-center gap-1.5 text-[11px] text-black/40">
          <Clock className="h-3 w-3" />
          <span>{time}</span>
        </div>
        {featured && (
          <span className="text-[11px] font-bold text-[#00D26A] group-hover:underline flex items-center gap-1">
            Read <ChevronRight className="h-3 w-3" />
          </span>
        )}
      </div>
    </div>
  </div>
);

export default function Home() {
  const [location] = useLocation();

  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: "Stablecoin Intelligence — Stablecoin News, Data & Intelligence",
      description: "The living infotainment magazine for the stablecoin economy — news, prices, voices, and research, all in one place.",
      keywords: "stablecoin news, what is a stablecoin, stablecoin swap, USDT price, USDC price, agentic commerce, agentic economy, PayFi, stablecoin regulation 2026, stablecoin yield, stablecoin payment, send money with stablecoins, stablecoin intelligence",
      url: "https://example.com",
      type: "website",
    });

    // Set document title directly for SEO
    document.title = "Stablecoin Intelligence — Stablecoin News, Data & Intelligence";

    // Add structured data
    addStructuredData({
      "@context": "https://schema.org",
      "@graph": [
        getOrganizationSchema(),
        getWebSiteSchema(),
        {
          "@type": "WebSite",
          "@id": "https://example.com/#website",
          "url": "https://example.com",
          "name": "Stablecoin Intelligence",
          "potentialAction": {
            "@type": "SearchAction",
            "target": {
              "@type": "EntryPoint",
              "urlTemplate": "https://example.com/glossary?q={search_term_string}"
            },
            "query-input": "required name=search_term_string"
          }
        }
      ],
    });
  }, []);
  const [, setLocation] = useLocation();
  const [scrollY, setScrollY] = useState(0);
  const [offset, setOffset] = useState(0);
  
  // Fetch articles from database (slim list — no content field, 5-min server cache)
  // keepPreviousData: keep showing last known articles during background revalidation (prevents flicker)
  const { data: articlesData, isLoading: articlesLoading } = trpc.articles.getList.useQuery(undefined, {
    placeholderData: keepPreviousData,
  });
  const articles = articlesData || [];

  // ⚠️  CRITICAL — DO NOT REMOVE OR MERGE INTO getList ⚠️
  // getFeatured fetches a SINGLE article WITH the full `content` field.
  // getList (used for all other article lists) deliberately strips `content` to reduce
  // payload size (~80KB vs 773KB). This means article.content from getList is ALWAYS null.
  // The featured card MUST use this separate query to get the full text for the gradient-fade display.
  // See: server/db.ts getFeaturedArticle(), server/routers.ts articles.getFeatured
  // See: HOMEPAGE_RULES.md Rule 1 for the full explanation and forbidden patterns.
  const { data: featuredArticleData } = trpc.articles.getFeatured.useQuery();
  
  // Featured article logic:
  // - Main featured (large card): most recent article with featured=1 (SoFi)
  // - Secondary featured (2 stacked cards): next 2 articles with featured=1 (Wirex, Rhythmic)
  // - Horizontal scroll: all non-featured articles, most recent first
  const sortByDate = (a: any, b: any) => {
    const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return dateB - dateA;
  };
  // Featured tier system: featured=3 → top hero, featured=2 → slot 1, featured=1 → slot 2
  // Number() coercion handles tRPC serialisation returning featured as string
  const topHero = articles.filter(a => Number(a.featured) === 3);
  const slot1 = articles.filter(a => Number(a.featured) === 2);
  const slot2 = articles.filter(a => Number(a.featured) === 1);
  // Exactly ONE big hero card (1 big + 2 small = 3 featured). Defends against
  // the data having multiple featured=3 articles.
  const featuredArticles = (topHero.length > 0 ? topHero : slot1.length > 0 ? slot1 : []).slice(0, 1);
  const latestArticles = [...slot1, ...slot2].slice(0, 2);
  // Horizontal scroll row: non-featured articles, most recent first
  const scrollingArticles = articles
    .filter(a => (Number(a.featured) === 0 || !a.featured) && a.image)
    .sort(sortByDate)
    .slice(0, 8);
  // Editorial pool: non-featured articles with images, daily-shuffled.
  // Spotlight + Popular slice non-overlapping windows so they don't
  // duplicate each other or the date-sorted "Latest" sections.
  const editorialPool = useMemo(
    () =>
      dailyShuffle(
        articles.filter(a => (Number(a.featured) === 0 || !a.featured) && a.image)
      ),
    [articles]
  );
  const spotlightArticles = editorialPool.slice(0, 1);
  const popularArticles = editorialPool.slice(1, 7);
  // Latest news list: non-featured articles for Section B left panel
  const latestNewsList = articles
    .filter(a => Number(a.featured) === 0 || !a.featured)
    .sort(sortByDate)
    .slice(0, 8);
  const [mobileTooltipOpen, setMobileTooltipOpen] = useState<string | null>(null);

  const cardsScrollRef = useRef<HTMLDivElement>(null);
  const scrollCards = (dir: 'left' | 'right') => {
    const el = cardsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'right' ? 440 : -440, behavior: 'smooth' });
  };
  const { data: user } = trpc.auth.me.useQuery();
  
  // Fetch ALL stablecoins with full CoinGecko data (volumes, sparklines, market caps)
  const { data: allStablecoins, isLoading: isLoadingStablecoins, refetch: refetchPrices } = trpc.stablecoins.getPrices.useQuery(undefined, {
    refetchInterval: 5 * 60 * 1000, // Refresh every 5 minutes — prices barely move
    staleTime: 60 * 1000, // Consider fresh for 1 minute
    // keepPreviousData: keep showing last known prices during background revalidation (prevents flicker)
    placeholderData: keepPreviousData,
  });

  // Refresh meta description with the live stablecoin count once prices load.
  useEffect(() => {
    const count = allStablecoins?.length || 0;
    if (count === 0) return;
    updateSEO({
      title: "Stablecoin Intelligence — Stablecoin News, Data & Intelligence",
      description: `Tracking ${count} stablecoins in real time — the living infotainment magazine for the stablecoin economy.`,
      keywords: "stablecoin news, what is a stablecoin, stablecoin swap, USDT price, USDC price, agentic commerce, agentic economy, PayFi, stablecoin regulation 2026, stablecoin yield, stablecoin payment, send money with stablecoins, stablecoin intelligence",
      url: "https://example.com",
      type: "website",
    });
  }, [allStablecoins?.length]);
  
  // Sparklines come directly from getPrices (DB-cached, no separate API call needed)
  // Build a sparkline map from the allStablecoins data for quick lookup
  const sparklines = useMemo(() => {
    if (!allStablecoins) return {};
    const map: Record<string, number[]> = {};
    for (const coin of allStablecoins) {
      if (coin.sparkline && coin.sparkline.length > 0) {
        map[coin.id] = coin.sparkline;
        if (coin.coingeckoId) map[coin.coingeckoId] = coin.sparkline;
      }
    }
    return map;
  }, [allStablecoins]);
  
  useEffect(() => {
    const interval = setInterval(() => setOffset(prev => (prev - TICKER_SCROLL_SPEED) % TICKER_SCROLL_RESET), TICKER_SCROLL_INTERVAL);
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener('scroll', handleScroll);
    return () => {
      clearInterval(interval);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);



  // NOTE: the homepage price strip is rendered by the self-contained <StablecoinTicker/>
  // below. The old in-page ticker-item builder + a hardcoded fake-price fallback
  // (USDC 1.0001 / USDT 0.9998 / …) were dead code — removed so we can never render
  // invented prices.
  // Breaking news ticker: use recent article titles (same logic as News page)
  const jan26_2026 = new Date('2026-01-26T00:00:00Z');
  const recentArticles = articles.filter(a => a.publishedAt && new Date(a.publishedAt) >= jan26_2026);
  const breakingNewsTitles = recentArticles.length > 0 ? recentArticles.map(a => a.title) : articles.slice(0, 10).map(a => a.title);

  return (
    <div className="min-h-screen bg-white" role="document">
      <Header />
      <StablecoinTicker />
      <BreakingNewsTicker topClass="top-[53px] sm:top-[83px]" />
      {/* HERO — text + clip of the day */}
      <main id="main-content">
      <EditorialHero stablecoinCount={allStablecoins?.length ?? undefined} />
      <PulseStrip />
      {/* Safety Scores — strategy pillar #1: "is it safe?". Real A–D grades. */}
      <SafetyScoresSection />
      {/* Top Voices, promoted to sit directly under the PulseStrip so the
          homepage opens with two live signals: the data pulse and the voices. */}
      <TopVoicesStrip />

      {/* STABLECOIN CHART CARDS */}
      <section className="py-6 bg-white overflow-hidden">
          {/* Arrow buttons — desktop only */}
          <div className="hidden sm:flex items-center justify-end gap-2 px-4 sm:px-6 lg:px-8 mb-2">
            <button
              onClick={() => scrollCards('left')}
              className="w-8 h-8 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll left"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => scrollCards('right')}
              className="w-8 h-8 flex items-center justify-center border border-black hover:bg-black hover:text-white transition-colors"
              aria-label="Scroll right"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          {/* Full-bleed horizontal scroll — outside .container so padding doesn't clip cards */}
          <div
            ref={cardsScrollRef}
            className="flex gap-3 overflow-x-auto pb-2 px-4 sm:px-6 lg:px-8 justify-start xl:justify-center"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {isLoadingStablecoins ? (
              ['USDT', 'USDC', 'XAUT', 'EURC', 'MXNB', 'AXCNH', 'JPYC', 'XSGD'].map((ticker, i) => (
                <div key={i} className="flex-none w-[200px] bg-white border border-black rounded-none p-4 animate-pulse">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-gray-100" />
                      <div className="w-12 h-4 bg-gray-100 rounded" />
                    </div>
                    <div className="w-16 h-4 bg-gray-100 rounded" />
                  </div>
                  <div className="w-24 h-7 bg-gray-100 rounded mb-1" />
                  <div className="flex justify-between">
                    <div className="w-12 h-3 bg-gray-100 rounded" />
                    <div className="w-16 h-3 bg-gray-100 rounded" />
                  </div>
                  <div className="mt-3 h-16 bg-gray-50 rounded" />
                </div>
              ))
            ) : (() => {
              const featuredCoins: any[] = [];
              
              if (!allStablecoins || allStablecoins.length === 0) {
                return [];
              }
              
              // Show specific 8 coins: USDT, USDC, XAUT, EURC, MXNB, AXCNH, JPYC, XSGD
              const featuredTickers = ['USDT', 'USDC', 'XAUT', 'EURC', 'MXNB', 'AXCNH', 'JPYC', 'XSGD'];
              
              featuredTickers.forEach((ticker) => {
                const coin = allStablecoins.find(c => c.symbol.toUpperCase() === ticker);
                if (coin) {
                  // Format value with smart units: B for billions, M for millions
                  const formatValue = (val: number, label: string) => {
                    if (val >= 1e9) return `${label} $${(val / 1e9).toFixed(2)}B`;
                    if (val >= 1e6) return `${label} $${(val / 1e6).toFixed(1)}M`;
                    if (val >= 1e3) return `${label} $${(val / 1e3).toFixed(0)}K`;
                    return `${label} $${val.toFixed(0)}`;
                  };
                  // Use MCap when volume is zero or negligible (<$10K)
                  const vol = coin.total_volume || 0;
                  const mcap = coin.market_cap || 0;
                  const displayValue = vol >= 10000
                    ? formatValue(vol, 'Vol')
                    : mcap > 0
                    ? formatValue(mcap, 'MCap')
                    : 'Vol N/A';
                  featuredCoins.push({
                    id: coin.id,
                    name: coin.symbol.toUpperCase(),
                    price: `$${coin.current_price?.toFixed(4) || '0.0000'}`,
                    change: `${(coin.price_change_percentage_24h || 0) >= 0 ? '+' : ''}${(coin.price_change_percentage_24h || 0).toFixed(2)}%`,
                    up: (coin.price_change_percentage_24h || 0) >= 0,
                    volume: displayValue,
                    tag: ticker === 'USDT' || ticker === 'USDC' ? 'Top MCP' : 'Featured',
                    sparkline: sparklines?.[coin.id] || null,
                    logo: coin.image
                  });
                }
              });
              
              return featuredCoins;
            })().map((coin, i) => (
              <div
                key={i}
                role="link"
                tabIndex={0}
                aria-label={`View ${coin.name} details`}
                className="flex-none w-[200px] bg-white border border-black rounded-none p-4 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
                onClick={() => setLocation(`/stablecoins/${coin.name}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLocation(`/stablecoins/${coin.name}`); } }}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <StablecoinLogo 
                      imageUrl={coin.logo}
                      name={coin.name}
                      ticker={coin.id}
                      size="md"
                    />
                    <span className="font-bold text-gray-900">{coin.name}</span>
                  </div>
                  <span className="text-[10px] px-2 py-1 rounded-full bg-gray-100 text-gray-600">{coin.tag}</span>
                </div>
                <div className="text-2xl font-bold text-gray-900 mb-1">{coin.price}</div>
                <div className="flex items-center justify-between text-xs">
                  <span className={coin.up ? 'text-[#00D26A]' : 'text-red-500'}>
                    {coin.up ? '↑' : '↓'} {coin.change}
                  </span>
                  <span className="text-gray-500">{coin.volume}</span>
                </div>
                {/* SVG Line Chart */}
                <div className="mt-3 h-16 w-full">
                  {coin.sparkline && coin.sparkline.length > 0 ? (
                    <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="block">
                      <defs>
                        <linearGradient id={`gradient-${i}`} x1="0%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor={coin.up ? '#00D26A' : '#ef4444'} stopOpacity="0.3" />
                          <stop offset="100%" stopColor={coin.up ? '#00D26A' : '#ef4444'} stopOpacity="0.05" />
                        </linearGradient>
                      </defs>
                      {(() => {
                        const data = coin.sparkline;
                        const min = Math.min(...data);
                        const max = Math.max(...data);
                        const range = max - min || 1;
                        const width = 100;
                        const height = 100;
                        const padding = 5;
                        
                        // Generate SVG path for line
                        const points = data.map((value: number, idx: number) => {
                          const x = (idx / (data.length - 1)) * width;
                          const y = height - ((value - min) / range) * (height - padding * 2) - padding;
                          return `${x},${y}`;
                        });
                        
                        const linePath = `M ${points.join(' L ')}`;
                        
                        // Generate SVG path for area fill
                        const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
                        
                        return (
                          <>
                            {/* Area fill */}
                            <path
                              d={areaPath}
                              fill={`url(#gradient-${i})`}
                              vectorEffect="non-scaling-stroke"
                            />
                            {/* Line */}
                            <path
                              d={linePath}
                              fill="none"
                              stroke={coin.up ? '#00D26A' : '#ef4444'}
                              strokeWidth="2"
                              vectorEffect="non-scaling-stroke"
                            />
                          </>
                        );
                      })()}
                    </svg>
                  ) : (
                    // Fallback if no sparkline data
                    <div className="h-full flex items-center justify-center text-gray-500 text-xs">
                      No chart data
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
      </section>

      {/* NEWS & EDITORIAL - MAGAZINE LAYOUT */}
      <section className="pt-16 pb-0 bg-white">
        <div className="container">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl sm:text-4xl font-bold text-gray-900">Stablecoin News & Research</h2>
            <Link href="/news" className="text-[#00D26A] font-semibold flex items-center gap-1 text-sm">
              View All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Editorial layout: 1 hero card (2/3 width) + 2 secondary cards stacked (1/3 width) */}
          {articlesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 h-[420px] bg-gray-100 border border-black/10 animate-pulse" />
              <div className="flex flex-col gap-4">
                <div className="h-[200px] bg-gray-100 border border-black/10 animate-pulse" />
                <div className="h-[200px] bg-gray-100 border border-black/10 animate-pulse" />
              </div>
            </div>
          ) : articles.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p className="text-lg">No articles available. Check back soon!</p>
            </div>
          ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {/* LEFT: Hero featured article — spans 2 of 3 columns */}
            <div className="md:col-span-2 flex flex-col">
              {featuredArticles.map((article) => {
                const fullContent = featuredArticleData?.id === article.id
                  ? (featuredArticleData.content ? cleanArticleContent(featuredArticleData.content) : article.excerpt)
                  : article.excerpt;
                return (
                  <Link key={article.id} href={`/news/${article.slug}`} className="flex-1 flex flex-col">
                    <div className="flex-1 flex flex-col">
                      <NewsCard
                        title={article.title}
                        excerpt={fullContent}
                        category={article.category || 'NEWS'}
                        time={formatDate(article.publishedAt)}
                        featured
                        image={posterFor(article.image)}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
            
            {/* RIGHT: 2 secondary articles stacked in 1/3 column */}
            <div className="flex flex-col gap-4">
              {latestArticles.map((article) => (
                <Link key={article.id} href={`/news/${article.slug}`} className="flex-1 flex flex-col">
                  <div className="flex-1 flex flex-col">
                    <NewsCard
                      title={article.title}
                      excerpt={article.excerpt}
                      category={article.category || 'NEWS'}
                      time={formatDate(article.publishedAt)}
                      featured={false}
                      image={article.image || '/news/placeholder.png'}
                    />
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* HORIZONTAL SCROLL ROW — more recent articles */}
          {scrollingArticles.length > 0 && (
            <div className="mt-6 relative">
              <div
                className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {scrollingArticles.map((article) => (
                  <Link key={article.id} href={`/news/${article.slug}`} className="flex-none w-[260px]">
                    <div className="group bg-white border-2 border-black/10 hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[3px] hover:-translate-y-[3px] transition-all cursor-pointer h-full flex flex-col overflow-hidden">
                      <div className="relative aspect-[16/9] overflow-hidden flex-shrink-0">
                        <img
                          src={imgResized(posterFor(article.image), 800)}
                          alt={article.title}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          onError={(e) => { const el = e.currentTarget.parentElement; if (el) el.style.display = 'none'; }}
                        />
                      </div>
                      <div className="p-3 flex flex-col flex-1">
                        {article.category && (
                          <Badge className="w-fit mb-2 bg-black text-white rounded-none px-2 py-0.5 text-[10px]">
                            {article.category}
                          </Badge>
                        )}
                        <h3 className="text-sm font-bold leading-tight line-clamp-2 group-hover:text-[#00D26A] transition-colors mb-2">
                          {article.title}
                        </h3>
                        <div className="mt-auto flex items-center gap-1 text-[10px] text-gray-500">
                          <Clock className="h-3 w-3" />
                          <span>{formatDate(article.publishedAt)}</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
                {/* See all card */}
                <Link href="/news" className="flex-none w-[180px]">
                  <div className="h-full border-2 border-dashed border-black/20 hover:border-[#00D26A] hover:bg-[#00D26A]/5 transition-all cursor-pointer flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <ArrowRight className="w-8 h-8 text-[#00D26A]" />
                    <span className="text-sm font-bold text-gray-700">View All Articles</span>
                    <span className="text-xs text-gray-500">{articles.length}+ stories</span>
                  </div>
                </Link>
              </div>
            </div>
          )}
          </>
          )}
        </div>
      </section>
      {/* ===== CLIPS RAIL ===== */}
      <ClipsRail />

      {/* ===== INDICES STRIP ===== */}
      <IndicesStrip />

      {/* ===== MINI DIRECTORY ===== */}
      <MiniDirectory />

      {/* ===== SECTION A: SPOTLIGHT SPLIT (50/50) ===== */}
      {/* Left: Secondary featured article | Right: Knowledge is Power carousel */}
      <section className="py-16 bg-gray-50 border-t border-gray-200">
        <div className="container">
          <div className="grid md:grid-cols-2 gap-8 items-stretch">

            {/* LEFT: Spotlight — secondary featured article (not the main one shown above) */}
            <div className="flex flex-col">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
                <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Spotlight</span>
              </div>
              {articlesLoading ? (
                <div className="flex-1 bg-gray-200 animate-pulse" style={{minHeight: '460px'}} />
              ) : spotlightArticles.length > 0 ? (
                <Link href={`/news/${spotlightArticles[0].slug}`} className="flex-1 flex">
                  <div className="group w-full bg-white border-2 border-black hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:-translate-x-[3px] hover:-translate-y-[3px] transition-all cursor-pointer overflow-hidden flex flex-col">
                    <div className="relative w-full overflow-hidden" style={{paddingBottom: '56.25%'}}>
                      <img
                        src={imgResized(posterFor(spotlightArticles[0].image), 1000)}
                        alt={spotlightArticles[0].title}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => { const el = e.currentTarget.parentElement; if (el) el.style.display = 'none'; }}
                      />
                      {spotlightArticles[0].category && (
                        <span className="absolute top-4 left-4 bg-black text-white text-[10px] font-bold px-2 py-1 uppercase tracking-wider">
                          {spotlightArticles[0].category}
                        </span>
                      )}
                    </div>
                    <div className="p-6 flex flex-col flex-1">
                      <h3 className="text-xl font-bold leading-snug group-hover:text-[#00D26A] transition-colors mb-3 line-clamp-3">
                        {spotlightArticles[0].title}
                      </h3>
                      {spotlightArticles[0].excerpt && (
                        <p className="text-gray-500 text-sm leading-relaxed line-clamp-3 mb-4 flex-1">
                          {spotlightArticles[0].excerpt}
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-4 border-t border-gray-100 mt-auto">
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <Clock className="h-3 w-3" />
                          <span>{formatDate(spotlightArticles[0].publishedAt)}</span>
                        </div>
                        <span className="text-xs font-bold text-[#00D26A] flex items-center gap-1">
                          Read Article <ChevronRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ) : null}
            </div>

            {/* RIGHT: Knowledge is Power carousel */}
            <div className="flex flex-col">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
                <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Explore Stablecoin Intelligence</span>
              </div>

              {/* 2×2 grid of feature cards — horizontal scroll on mobile, 2×2 grid on desktop */}
              <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide md:grid md:grid-cols-2 md:overflow-visible md:pb-0 flex-1"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>

                {/* Safety Scores */}
                <Link href="/safety" className="flex flex-none w-[240px] md:w-auto">
                  <div className="group w-full bg-white border border-black p-5 hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer flex flex-col">
                    <div className="w-10 h-10 bg-[#00D26A] flex items-center justify-center mb-4 flex-shrink-0">
                      <ShieldCheck className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1">Safety Scores</h3>
                    <p className="text-xs text-gray-500 mb-4 flex-1">A–D grades on every stablecoin — reserves, peg, liquidity and maturity.</p>
                    <span className="text-[#00D26A] text-xs font-bold flex items-center gap-1">See the grades <ArrowRight className="w-3 h-3" /></span>
                  </div>
                </Link>

                {/* Stablecoin Directory */}
                <Link href="/stablecoins" className="flex flex-none w-[240px] md:w-auto">
                  <div className="group w-full bg-white border border-black p-5 hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer flex flex-col">
                    <div className="w-10 h-10 bg-gray-900 flex items-center justify-center mb-4 flex-shrink-0">
                      <Coins className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1">Stablecoin Directory</h3>
                    <p className="text-xs text-gray-500 mb-4 flex-1">Every stablecoin, one honest row — live prices, reserves and chain coverage.</p>
                    <span className="text-[#00D26A] text-xs font-bold flex items-center gap-1">Browse the directory <ArrowRight className="w-3 h-3" /></span>
                  </div>
                </Link>

                {/* News */}
                <Link href="/news" className="flex flex-none w-[240px] md:w-auto">
                  <div className="group w-full bg-white border border-black p-5 hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer flex flex-col">
                    <div className="w-10 h-10 bg-[#00D26A] flex items-center justify-center mb-4 flex-shrink-0">
                      <Newspaper className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1">News</h3>
                    <p className="text-xs text-gray-500 mb-4 flex-1">The live stablecoin newsroom — regulation, flows and the voices moving markets.</p>
                    <span className="text-[#00D26A] text-xs font-bold flex items-center gap-1">Read the Wire <ArrowRight className="w-3 h-3" /></span>
                  </div>
                </Link>

                {/* Glossary & Research */}
                <Link href="/knowledge" className="flex flex-none w-[240px] md:w-auto">
                  <div className="group w-full bg-white border border-black p-5 hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all cursor-pointer flex flex-col">
                    <div className="w-10 h-10 bg-gray-900 flex items-center justify-center mb-4 flex-shrink-0">
                      <BookOpen className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 mb-1">Glossary & Research</h3>
                    <p className="text-xs text-gray-500 mb-4 flex-1">120+ terms explained, deep-dive reports and regulatory guides.</p>
                    <span className="text-[#00D26A] text-xs font-bold flex items-center gap-1">Explore knowledge <ArrowRight className="w-3 h-3" /></span>
                  </div>
                </Link>
              </div>
            </div>

          </div>
        </div>
      </section>



      {/* ===== SECTION C: POPULAR ARTICLES ROW ===== */}
      {popularArticles.length > 0 && (
        <section className="py-16 bg-gray-50 border-t border-gray-200">
          <div className="container">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
                <span className="text-xs font-bold text-gray-700 uppercase tracking-widest">Popular Articles</span>
              </div>
              <Link href="/news" className="text-[#00D26A] text-xs font-semibold flex items-center gap-1 hover:underline">
                View All <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            {/* Mobile: horizontal scroll. sm+: 3-column grid. lg+: 6-column grid. Card style matches News page Recommended section exactly. */}
            <div className="flex overflow-x-auto gap-4 pb-2 scrollbar-hide sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0 lg:grid-cols-6">
              {popularArticles.map((article) => (
                <Link key={article.id} href={`/news/${article.slug}`} className="flex-none w-[200px] sm:w-auto">
                  <div className="group bg-white rounded-none overflow-hidden transition-all hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:-translate-x-[3px] hover:-translate-y-[3px] cursor-pointer">
                    {article.image && (
                      <div className="image-container relative aspect-[16/9] overflow-hidden">
                        <img
                          src={imgResized(posterFor(article.image), 800)}
                          alt={article.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          onError={(e) => { const c = e.currentTarget.closest('.image-container'); if (c) (c as HTMLElement).style.display = 'none'; }}
                        />
                      </div>
                    )}
                    <div className="p-3">
                      {article.category && (
                        <Badge className="mb-2 bg-black/5 text-black rounded-none text-[10px] px-2 py-0.5">
                          {article.category}
                        </Badge>
                      )}
                      <h4 className="text-sm font-bold leading-tight line-clamp-2 group-hover:text-[#00D26A] transition-colors mb-2">
                        {article.title}
                      </h4>
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <Clock className="h-3 w-3" />
                        <span>{formatDate(article.publishedAt)}</span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}



      {/* KNOWLEDGE CENTER SECTION */}
      <section className="py-16 bg-gray-50">
        <div className="container">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm mb-6">
                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                <span className="text-gray-600">Expert Resources</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-extrabold mb-6 text-gray-900">
                KNOWLEDGE <span className="text-[#00D26A]">CENTER</span>
              </h2>
              <p className="text-xl text-gray-600 mb-8">
                Future of money and finance research. Deep-dive reports, comprehensive glossary, and educational guides on stablecoin markets.
              </p>
              
              <div className="space-y-3 mb-8">
                {['In-depth research reports', 'Complete stablecoin glossary', 'Regulatory compliance guides', 'Market analysis frameworks'].map((item, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#00D26A]/10 flex items-center justify-center">
                      <Check className="w-3 h-3 text-[#00D26A]" />
                    </div>
                    <span className="text-gray-700">{item}</span>
                  </div>
                ))}
              </div>

              <Link href="/knowledge-center">
                <button className="px-8 py-4 bg-gray-900 text-white font-bold rounded-none flex items-center gap-2 hover:bg-gray-800 transition border border-black">
                  Explore Knowledge Center <ArrowRight className="w-5 h-5" />
                </button>
              </Link>
            </div>

            {/* Knowledge Resources */}
              <div className="bg-white rounded-none border border-black overflow-hidden shadow-none transition-all duration-300 hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px]">
              <div className="p-6 border-b-2 border-black">
                <h3 className="font-bold text-xl text-gray-900">Resource Categories</h3>
                <p className="text-gray-500 text-sm">Expert knowledge base</p>
              </div>
              <div className="divide-y-2 divide-black">
                {[
                  { name: 'Research Reports', count: 'In-depth analysis', icon: '📊', color: 'bg-blue-100 text-blue-700' },
                  { name: 'Stablecoin Glossary', count: '120+ terms', icon: '📖', color: 'bg-green-100 text-green-700' },
                  { name: 'Regulatory Guides', count: '47 jurisdictions', icon: '⚖️', color: 'bg-purple-100 text-purple-700' },
                ].map((resource, i) => (
                  <div key={i} className="p-4 flex items-center gap-4 hover:bg-gray-50 transition cursor-pointer">
                    <div className={`w-12 h-12 rounded-none border border-black flex items-center justify-center text-2xl ${resource.color}`}>
                      {resource.icon}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-gray-900">{resource.name}</div>
                      <div className="text-sm text-gray-500">{resource.count}</div>
                    </div>
                    <div className="text-gray-500">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      </main>

      {/* Attribution strip */}
      <a href={UPSTREAM_SITE_URL} target="_blank" rel="noopener noreferrer" className="block border-t border-black/10 bg-[#fafafa] hover:bg-gray-100 transition-colors">
        <div className="container py-3.5 flex items-center justify-center gap-2 text-center text-xs sm:text-sm text-gray-500">
          <span className="font-bold text-gray-700">Stablecoin Intelligence</span>
          <span className="text-gray-300 hidden sm:inline">·</span>
          <span className="hidden sm:inline">real-time stablecoin market data</span>
          <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
        </div>
      </a>

      {/* FOOTER */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="container">
          {/* Logo */}
          <Link href="/">
            <img src="/stablecoinintel-logo-white.webp" alt="Stablecoin Intelligence - Stablecoin Intelligence Platform" className="h-8 mb-6" />
          </Link>
          
          {/* Tagline */}
          <p className="text-gray-400 text-sm mb-6">
            Stablecoin market intelligence. Real-time data, breaking news, and expert analysis.
          </p>
          
          {/* Platform Links - One Line */}
          <div className="flex flex-wrap items-center gap-6 mb-6 text-sm">
            <span className="text-gray-500 font-semibold">Platform</span>
            <Link href="/stablecoins" className="text-gray-400 hover:text-[#00D26A] transition">Stablecoins</Link>
            <Link href="/news" className="text-gray-400 hover:text-[#00D26A] transition">News</Link>
            <Link href="/knowledge-center" className="text-gray-400 hover:text-[#00D26A] transition">Knowledge Center</Link>
            <Link href="/about" className="text-gray-400 hover:text-[#00D26A] transition">About</Link>
          </div>

          {/* Bottom Bar */}
          <div className="pt-6 border-t border-gray-800 flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-gray-500 text-sm">
              © 2026 Stablecoin Intelligence. All rights reserved.
            </p>
            
            {/* X Social Link Only */}
            <div className="flex items-center gap-6">
              <a href="https://x.com/yourhandle" target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-[#00D26A] transition">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
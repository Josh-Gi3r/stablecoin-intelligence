import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { updateSEO, addStructuredData, getOrganizationSchema, getBreadcrumbSchema, getFAQSchema, getCollectionPageSchema } from '@/lib/seo';
import Header from '@/components/Header';
import { StablecoinTicker } from '@/components/StablecoinTicker';
import { BreakingNewsTicker } from '@/components/BreakingNewsTicker';
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Clock, TrendingUp, Star, Flame, Eye, ArrowRight, Mic } from "lucide-react";
import { trpc } from '@/lib/trpc';
import { posterFor } from '@/lib/articleMedia';
import { imgResized } from '@/lib/img';
import { VoiceCard, type VoiceCardData } from '@/components/articles/VoiceCard';
import { WireFeed } from '@/components/articles/WireFeed';
import { getClipsForHomeRail } from '@/data/clips';
import { dailyShuffle } from '@/lib/articleSelection';
import { keepPreviousData } from '@tanstack/react-query';
import { cleanArticleContent } from '@/lib/articleUtils';
import { useMobilePullToRefresh } from '@/hooks/useMobilePullToRefresh';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function News() {
  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: "Stablecoin News & Voices | Stablecoin Intelligence",
      description: "Stablecoin Intelligence's live stablecoin newsroom. Breaking stories, voices from issuers and regulators, and analysis on USDC, USDT, PayFi, and digital payments.",
      keywords: "stablecoin news 2026, USDT vs USDC news, PayFi news, stablecoin regulation, stablecoin voices, Stablecoin Intelligence Wire, USDC news, crypto remittance news",
      url: "https://example.com/news",
      type: "website",
    });

    addStructuredData([
      getCollectionPageSchema({
        name: 'Stablecoin News & Voices | Stablecoin Intelligence',
        description: 'Stablecoin Intelligence\'s live stablecoin newsroom. Breaking stories, voices from issuers and regulators, and deep-dive market analysis on USDC, USDT, PayFi, and digital payments.',
        url: 'https://example.com/news',
      }),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'News', url: 'https://example.com/news' },
      ]),
      getOrganizationSchema(),
      getFAQSchema([
        {
          question: 'What is a stablecoin?',
          answer: 'A stablecoin is a type of cryptocurrency designed to maintain a stable value by pegging it to a reference asset such as the US dollar, euro, or gold. The most widely used stablecoins include USDT (Tether) and USDC (Circle), both pegged 1:1 to the US dollar.',
        },
        {
          question: 'What is the difference between USDT and USDC?',
          answer: 'USDT (Tether) and USDC (Circle) are both USD-pegged stablecoins. USDT is the largest by market cap with over $140 billion in circulation, while USDC is known for its regulatory compliance and transparent reserve audits. USDC is issued by Circle, a US-regulated company, while Tether is issued by Tether Limited.',
        },
        {
          question: 'How do stablecoin payments work?',
          answer: 'Stablecoin payments allow users to send and receive money globally using blockchain networks. Senders transfer stablecoins like USDC or USDT directly to recipients\' wallet addresses, settling in seconds with near-zero fees compared to traditional wire transfers. Companies like Visa, Stripe, and Bridge now offer stablecoin-linked debit cards accepted at millions of merchants worldwide.',
        },
        {
          question: 'What is PayFi?',
          answer: 'PayFi (Payment Finance) refers to the convergence of stablecoin payments and decentralized finance (DeFi) yield. PayFi protocols allow users to earn yield on stablecoins while using them for everyday payments, enabling money to work simultaneously as a medium of exchange and a yield-generating asset.',
        },
      ]),
    ]);
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [showAll, setShowAll] = useState(false);

  // Defer the below-the-fold Voices + Drama widgets so their queries don't
  // batch with — and head-of-line block — the critical article fetch. tRPC's
  // httpBatchLink groups concurrent queries into one HTTP request, so without
  // this gate a slow voices/drama resolve delays the articles riding in the
  // same batch. They hydrate ~a beat later, off the critical path.
  const [secondaryReady, setSecondaryReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSecondaryReady(true), 400);
    return () => clearTimeout(t);
  }, []);

  // Voices feed for the Wire. Pulls from the same tRPC procedure that powers
  // the homepage strip so the cache is shared and the data stays consistent.
  const { data: voices } = trpc.voices.getTop.useQuery(undefined, {
    staleTime: 6 * 60 * 60 * 1000,
    refetchInterval: 6 * 60 * 60 * 1000,
    enabled: secondaryReady,
  });
  const voicePosts: VoiceCardData[] = (voices ?? []) as unknown as VoiceCardData[];

  // Drama lives on the Wire (not the homepage). Real cards from the daily
  // news pipeline; feeds into WireFeed as a first-class item type.
  const { data: dramaData } = trpc.drama.getCurrent.useQuery(undefined, {
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    enabled: secondaryReady,
  });

  // Fetch articles from database (slim list, no content field, 5-min server cache)
  // keepPreviousData: keep showing last known articles during background revalidation (prevents flicker)
  const { data: articlesData, isLoading: isLoadingArticles, isError: isArticlesError, refetch: refetchArticles } = trpc.articles.getList.useQuery(undefined, {
    placeholderData: keepPreviousData,
  });
  const { pull, refreshing } = useMobilePullToRefresh({
    onRefresh: async () => {
      await refetchArticles();
    },
  });
  
  // Filter to show only articles from last 6 weeks (42 days) from the latest article date
  // AND only show articles WITH images
  const allArticles = articlesData || [];
  const latestArticleDate = allArticles.length > 0
    ? new Date(Math.max(...allArticles.map(a => a.publishedAt ? new Date(a.publishedAt).getTime() : 0)))
    : new Date();
  const sixWeeksAgo = new Date(latestArticleDate);
  sixWeeksAgo.setDate(sixWeeksAgo.getDate() - 42);
  
  const articles = allArticles.filter(article => {
    if (!article.publishedAt) return false;
    // Allow articles with or without images
    const articleDate = new Date(article.publishedAt);
    return articleDate >= sixWeeksAgo;
  });

  // Get unique categories from articles
  const categories = Array.from(new Set(articles.map(a => a.category)));

  // Filter articles from Jan 26, 2026 onwards for breaking news ticker
  const jan26_2026 = new Date('2026-01-26T00:00:00Z');
  const recentArticles = articles.filter(article => {
    if (!article.publishedAt) return false;
    const articleDate = new Date(article.publishedAt);
    return articleDate >= jan26_2026;
  });
  
  const breakingNews = recentArticles.length > 0 
    ? recentArticles.map(a => a.title)
    : ["Loading latest news..."];

  const filteredArticles = articles.filter(article => {
    const cleanedExcerpt = cleanArticleContent(article.excerpt || '');
    const matchesSearch = article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         cleanedExcerpt.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(article.category);
    
    let matchesDate = true;
    if (dateRange !== "all" && article.publishedAt) {
      const articleDate = new Date(article.publishedAt);
      const now = new Date();
      const daysDiff = Math.floor((now.getTime() - articleDate.getTime()) / (1000 * 60 * 60 * 24));
      
      if (dateRange === "today") matchesDate = daysDiff === 0;
      else if (dateRange === "week") matchesDate = daysDiff <= 7;
      else if (dateRange === "month") matchesDate = daysDiff <= 30;
    }
    
    return matchesSearch && matchesCategory && matchesDate;
  });

  const sortedArticles = [...filteredArticles].sort((a, b) => {
    if (sortBy === "newest") {
      return new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime();
    } else if (sortBy === "oldest") {
      return new Date(a.publishedAt || 0).getTime() - new Date(b.publishedAt || 0).getTime();
    }
    return 0;
  });

  // Editorial sections
  // All featured articles sorted by date (newest first)
  const allFeatured = sortedArticles.filter(a => a.featured);
  const featuredArticle = allFeatured[0] || sortedArticles[0];
  // Side cards are the OTHER featured articles (2nd and 3rd featured), falling back to newest non-featured
  const sideCardArticles = allFeatured.length > 1
    ? allFeatured.slice(1, 3)
    : sortedArticles.filter(a => a.id !== featuredArticle?.id).slice(0, 2);
  const excludedIds = new Set([featuredArticle?.id, ...sideCardArticles.map(a => a.id)].filter(Boolean));
  // Exclude featured article AND both side cards from all other sections
  const articlesExcludingFeatured = sortedArticles.filter(a => !excludedIds.has(a.id));
  // Latest News stays genuinely date-sorted — that's its actual job.
  const latestNewsArticles = articlesExcludingFeatured.slice(0, 6);
  // Editorial sections (Trending / Recommended / Spotlight / Popular) draw from
  // a daily-shuffled pool of the OTHER articles, so they don't duplicate Latest
  // or each other. Same order all day; rotates at UTC midnight.
  const editorialPool = dailyShuffle(articlesExcludingFeatured.slice(6));
  const trendingArticles = editorialPool.slice(0, 5);
  const recommendedArticles = editorialPool.slice(5, 9);
  const spotlightArticles = editorialPool.slice(9, 11);
  const popularArticles = editorialPool.slice(11, 17);
  const editorialIds = new Set(editorialPool.slice(0, 17).map(a => a.id));
  const remainingArticles = showAll
    ? articlesExcludingFeatured.slice(6).filter(a => !editorialIds.has(a.id))
    : [];

  const handleCategoryToggle = (category: string) => {
    setSelectedCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  const formatDate = (dateString: string | Date | null) => {
    if (!dateString) return 'Unknown date';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const container = img.closest('.image-container');
    if (container) {
      (container as HTMLElement).style.display = 'none';
    }
  };

  return (
    <div className="min-h-screen bg-white" style={{ transform: pull ? `translateY(${pull}px)` : undefined, transition: pull ? "none" : "transform 200ms" }}>
      <Header />

      {(pull > 0 || refreshing) && (
        <div className="sm:hidden fixed top-[53px] left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
          <div className="bg-black text-white text-[11px] font-bold tracking-widest uppercase px-3 py-1.5 mt-1">
            {refreshing ? "Refreshing" : pull >= 70 ? "Release to refresh" : "Pull to refresh"}
          </div>
        </div>
      )}

      <StablecoinTicker />
      <BreakingNewsTicker />

      {/* Page Header */}
      <div className="bg-white border-b border-black/10">
        <div className="container pt-[53px] sm:pt-[53px] pb-8">
          <div className="flex items-center gap-3 mb-6">
            <svg className="h-6 w-6 text-[#00D26A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-sm font-bold text-[#00D26A] tracking-wider">NEWS</span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-[0.95] tracking-tight mb-4">
            <span className="text-gray-900">EVERY STORY,</span><br />
            <span className="text-[#00D26A]">EVERY VOICE,</span><br />
            <span className="text-gray-900">ONE FEED.</span>
          </h1>
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span>{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="border-b border-black/10">
        <div className="container py-8">
          <div className="flex flex-col gap-6">
            {/* Search Bar */}
            <div className="relative max-w-2xl">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-black/40" />
              <Input
                type="text"
                aria-label="Search news articles"
                placeholder="Search articles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12 h-12 rounded-none border-2 border-black/20 focus:border-black text-base"
                style={{ fontSize: "16px" }}
              />
            </div>

            {/* Filters Row */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
              {/* Category Pills — horizontal scroll on mobile */}
              <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap" style={{scrollbarWidth:'none'}}>
                {categories.map(category => (
                  <Button
                    key={category}
                    onClick={() => handleCategoryToggle(category)}
                    variant={selectedCategories.includes(category) ? "default" : "outline"}
                    className={`rounded-none h-9 px-4 text-sm font-medium transition-all ${
                      selectedCategories.includes(category)
                        ? 'bg-black text-white hover:bg-black/90'
                        : 'border-2 border-black/20 hover:border-black hover:bg-black/5'
                    }`}
                  >
                    {category}
                  </Button>
                ))}
                {selectedCategories.length > 0 && (
                  <Button
                    onClick={() => setSelectedCategories([])}
                    variant="ghost"
                    className="h-9 px-3 text-sm text-black/60 hover:text-black"
                  >
                    Clear
                  </Button>
                )}
              </div>

              {/* Date Range Select */}
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger className="w-[140px] h-9 rounded-none border-2 border-black/20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">Past Week</SelectItem>
                  <SelectItem value="month">Past Month</SelectItem>
                </SelectContent>
              </Select>

              {/* Sort Select */}
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[140px] h-9 rounded-none border-2 border-black/20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                </SelectContent>
              </Select>

              {/* Results Count */}
              <div className="ml-auto text-sm text-black/60">
                {sortedArticles.length} {sortedArticles.length === 1 ? 'article' : 'articles'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container py-12">
        {isLoadingArticles ? (
          <div className="text-center py-20">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-black border-r-transparent"></div>
            <p className="mt-4 text-black/60">Loading articles...</p>
          </div>
        ) : isArticlesError && sortedArticles.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-xl text-black/60 mb-4">Couldn't load the latest news.</p>
            <button
              type="button"
              onClick={() => refetchArticles()}
              className="text-sm font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-[#00D26A] hover:text-white transition px-4 py-2"
            >
              Try again
            </button>
          </div>
        ) : sortedArticles.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-xl text-black/60">No articles found matching your criteria.</p>
          </div>
        ) : (
          <div className="space-y-16">
            {/* HERO SECTION - Featured Article */}
            {featuredArticle && (
              <section>
                <div className="flex items-center gap-3 mb-6">
                  <Star className="h-5 w-5" />
                  <h2 className="text-2xl font-bold uppercase tracking-wide">Featured</h2>
                </div>
                {/* Featured Article Grid:
                   - mobile/tablet (<lg): single column, stacked
                   - desktop (lg+): 2fr main + 1fr sidebar with 2 stacked side cards
                */}
                <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6">
                  {/* Featured Article — spans 2 rows on lg+ */}
                  <Link href={`/news/${featuredArticle.slug}`} className="block lg:row-span-2">
                    <div className="group relative overflow-hidden rounded-none bg-white border-2 border-black/10 transition-all hover:shadow-[12px_12px_0_0_rgba(0,0,0,1)] hover:-translate-x-[4px] hover:-translate-y-[4px] cursor-pointer h-full">
                      {/* Image */}
                      {featuredArticle.image && (
                        <div className="image-container relative w-full overflow-hidden" style={{aspectRatio:'16/9'}}>
                          <img
                            src={imgResized(posterFor(featuredArticle.image), 1000)}
                            alt={featuredArticle.title}
                            onError={handleImageError}
                            loading="eager"
                            fetchPriority="high"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <Badge className="absolute top-4 left-4 bg-[#00D26A] text-black font-bold px-3 py-1 rounded-none">
                            FEATURED
                          </Badge>
                        </div>
                      )}
                      {/* Content */}
                      <div className="p-6 md:p-8">
                        <Badge className="w-fit mb-4 bg-black text-white rounded-none px-3 py-1">
                          {featuredArticle.category}
                        </Badge>
                        <h3 className="text-2xl md:text-3xl font-bold mb-4 leading-tight group-hover:text-[#00D26A] transition-colors">
                          {featuredArticle.title}
                        </h3>
                        <div className="relative mb-6">
                          <p className="text-base md:text-lg text-black/70 line-clamp-4">
                            {cleanArticleContent(featuredArticle.excerpt || featuredArticle.content || '')}
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-black/60">
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4" />
                            {formatDate(featuredArticle.publishedAt)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>

                  {/* Side cards — 2-col grid on mobile/tablet, stacked on lg+ */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-6 lg:contents">
                    {sideCardArticles.map((article) => (
                      <Link key={article.id} href={`/news/${article.slug}`} className="block">
                        <div className="group bg-white border-2 border-black/10 rounded-none overflow-hidden transition-all hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:-translate-x-[3px] hover:-translate-y-[3px] cursor-pointer h-full">
                          {article.image && (
                            <div className="image-container relative w-full overflow-hidden" style={{aspectRatio:'16/9'}}>
                              <img
                                src={imgResized(posterFor(article.image), 800)}
                                alt={article.title}
                                onError={handleImageError}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            </div>
                          )}
                          <div className="p-5">
                            <Badge className="mb-3 bg-black/5 text-black rounded-none text-xs px-2 py-1">
                              {article.category}
                            </Badge>
                            <h3 className="text-base font-bold mb-2 leading-tight line-clamp-2 group-hover:text-[#00D26A] transition-colors">
                              {article.title}
                            </h3>
                            <div className="flex items-center gap-2 text-xs text-black/50">
                              <Clock className="h-3 w-3" />
                              {formatDate(article.publishedAt)}
                            </div>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* LEADERS SECTION, live posts from issuers, PSPs, wallets, researchers, media */}
            {voicePosts.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <Mic className="h-5 w-5" />
                    <h2 className="text-2xl font-bold uppercase tracking-wide">Leaders</h2>
                    <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
                  </div>
                  <span className="hidden sm:block text-xs font-mono uppercase tracking-wider text-gray-500">
                    Live from X, updated every 5 min
                  </span>
                </div>
                {/* Mobile: horizontal snap rail of 12 voices, swipe through. */}
                <div className="sm:hidden flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide">
                  {voicePosts.slice(0, 12).map((v) => (
                    <div key={`${v.handle}-${v.createdAt ?? ""}`} className="flex-shrink-0 w-[80vw] max-w-[300px] snap-start">
                      <VoiceCard voice={v} dense />
                    </div>
                  ))}
                </div>
                {/* Desktop: 3x4 responsive grid. */}
                <div className="hidden sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {voicePosts.slice(0, 12).map((v) => (
                    <VoiceCard key={`${v.handle}-${v.createdAt ?? ""}`} voice={v} />
                  ))}
                </div>
              </section>
            )}

            <WireFeed
              articles={articlesExcludingFeatured}
              voices={voicePosts as any}
              clips={getClipsForHomeRail(6)}
              drama={dramaData?.cards ?? []}
              excludeFeaturedId={featuredArticle?.id}
            />
          </div>
        )}
      </div>
      
      {/* FOOTER */}
      <footer className="bg-gray-900 text-white py-12 px-6">
        <div className="">
          {/* Logo */}
          <Link href="/">
            <img src="/stablecoinintel-logo-white.webp" alt="Stablecoin Intelligence - Stablecoin Intelligence Platform" className="h-8 mb-6" />
          </Link>
          
          {/* Tagline */}
          <p className="text-gray-400 text-sm mb-6">
            Stablecoin market intelligence. Real-time data, breaking news, and expert analysis.
          </p>
          
          {/* Platform Links */}
          <div className="flex gap-6 text-sm mb-8">
            <Link href="/stablecoins" className="text-gray-400 hover:text-[#00D26A] transition">
              Stablecoins
            </Link>
            <Link href="/news" className="text-gray-400 hover:text-[#00D26A] transition">
              News
            </Link>
            <Link href="/knowledge-center" className="text-gray-400 hover:text-[#00D26A] transition">
              Knowledge Center
            </Link>
          </div>
          
          {/* Copyright and Social */}
          <div className="flex items-center justify-between border-t border-white/10 pt-6">
            <p className="text-gray-500 text-xs">
              © 2026 Stablecoin Intelligence. All rights reserved.
            </p>
            <div className="flex gap-4">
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

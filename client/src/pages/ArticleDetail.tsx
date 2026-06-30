import { useParams, Link } from "wouter";
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { updateSEO, addStructuredData, getArticleSchema, getBreadcrumbSchema, getOrganizationSchema } from '@/lib/seo';
import { ArrowLeft, Clock, Calendar, Share2, Linkedin, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from 'sonner';
import Header from "@/components/Header";
import { type Article } from '@/data/articles';
import { trpc } from '@/lib/trpc';
import { isHtmlEmbed, posterFor } from '@/lib/articleMedia';
import { imgResized } from '@/lib/img';
import { buildTickerIndex, transformInlineChildren } from '@/components/articles/InlineSparkline';

const MarkdownBody = lazy(() => import('@/components/content/MarkdownBody'));
const MarkdownSkeleton = lazy(() => import('@/components/content/MarkdownSkeleton'));

export default function ArticleDetail() {
  const params = useParams();

  const slug = params.slug as string;
  
  // Fetch article by slug from database
  const { data: article, isLoading } = trpc.articles.getBySlug.useQuery({ slug });

  // SEO optimization - update when article loads
  useEffect(() => {
    if (!article) return;

    // Extract first 155 characters for description
    const description = article.content
      ? article.content.substring(0, 155).replace(/[#*`\n]/g, ' ').trim() + '...'
      : article.excerpt || 'Read the full article on Stablecoin Intelligence.';

    updateSEO({
      title: `${article.title} | Stablecoin Intelligence Research`,
      description,
      keywords: `${article.category}, USDT vs USDC, stablecoin regulation 2026, PayFi explained, stablecoin payment processor, stablecoin news 2026`,
      author: 'Stablecoin Intelligence Research',
      url: `https://example.com/news/${article.slug}`,
      type: 'article',
      publishedTime: article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined,
      modifiedTime: article.updatedAt ? new Date(article.updatedAt).toISOString() : undefined,
      section: article.category,
    });

    // Extract keywords from title and category for AEO
    const titleWords = article.title.toLowerCase().split(/\s+/).filter((w: string) => w.length > 4);
    const keywords = [...new Set([
      article.category?.toLowerCase() || '',
      'USDT vs USDC',
      'stablecoin news 2026',
      'stablecoin regulation',
      'PayFi explained',
      ...titleWords.slice(0, 4)
    ])].filter(Boolean);

    // Add multiple JSON-LD schemas: NewsArticle + BreadcrumbList + Organization
    addStructuredData([
      getArticleSchema({
        title: article.title,
        description,
        author: 'Stablecoin Intelligence Research',
        datePublished: article.publishedAt ? new Date(article.publishedAt).toISOString() : new Date().toISOString(),
        dateModified: article.updatedAt ? new Date(article.updatedAt).toISOString() : undefined,
        image: article.image || 'https://example.com/og/stablecoinintel-preview.png',
        url: `https://example.com/news/${article.slug}`,
        category: article.category,
        keywords,
      }),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'News & Research', url: 'https://example.com/news' },
        { name: article.category || 'Article', url: `https://example.com/news?category=${encodeURIComponent(article.category || '')}` },
        { name: article.title, url: `https://example.com/news/${article.slug}` },
      ]),
      getOrganizationSchema(),
    ]);
  }, [article]);

  // Live ticker data for inline sparklines (top 100 coins, cached server-side 5 min)
  const { data: priceData } = trpc.stablecoins.getPrices.useQuery(undefined, {
    staleTime: 60_000,
  });
  const tickerIndex = useMemo(() => buildTickerIndex(priceData ?? []), [priceData]);

  // Fetch related articles (same category, excluding current) — uses slim list cache
  const { data: relatedArticles = [] } = trpc.articles.getList.useQuery(
    undefined,
    {
      enabled: !!article,
      select: (data) => data
        .filter((a: Article) => a.category === article?.category && a.id !== article?.id)
        .slice(0, 3)
    }
  );

  // Handle share functionality
  const handleShare = (platform: string) => {
    if (!article) return;
    
    const url = window.location.href;
    const text = article.title;
    
    switch (platform) {
      case 'twitter': {
        const xText = `${text}\n\nWorth reading if you follow stablecoins, digital assets, or the future of money. Full analysis on Stablecoin Intelligence:\n`;
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(url)}`, '_blank');
        break;
      }
      case 'linkedin': {
        const liText = `${text} — a sharp breakdown of what's moving in stablecoins and digital finance. Full article on Stablecoin Intelligence: ${url}`;
        window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}&summary=${encodeURIComponent(liText)}`, '_blank');
        break;
      }
      case 'copy':
        navigator.clipboard.writeText(url);
        toast.success("Link copied to clipboard");
        break;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="pt-[53px] sm:pt-[53px] container py-24 text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-[#00D26A] mx-auto mb-6"></div>
          <p className="text-gray-600 text-xl font-medium">Loading article...</p>
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="min-h-screen bg-white">
        <Header />
        <div className="pt-[53px] sm:pt-[53px] container py-24 text-center">
          <h1 className="text-4xl font-bold mb-4">Article Not Found</h1>
          <p className="text-gray-600 mb-8">The article you're looking for doesn't exist.</p>
          <Link href="/news">
            <Button>Back to News</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <Header />
      
      {/* Article Header */}
      <div className="container pt-[53px] sm:pt-[53px] pb-12">
        <Link href="/news">
          <Button variant="ghost" className="mb-6">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to News
          </Button>
        </Link>

        <Badge className="mb-4">{article.category}</Badge>
        
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-6 leading-tight">
          {article.title}
        </h1>

        <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-gray-600 mb-8">
          <div className="flex items-center gap-2">
            <a href="/about" className="font-medium hover:text-[#00D26A] transition-colors">{article.author}</a>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            <span>{article.publishedAt ? new Date(article.publishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            <span>{article.readTime}</span>
          </div>
        </div>

        {/* Social Share Buttons */}
        <div className="flex items-center gap-3 mb-12">
          <span className="text-sm text-gray-600 mr-2">Share:</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleShare('twitter')}
            title="Share on X"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleShare('linkedin')}
          >
            <Linkedin className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleShare('copy')}
          >
            <LinkIcon className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Article hero media — an HTML embed (live animation, framed like a
          video) renders in an iframe; a normal picture renders as <img>. Same
          full-width banner container + responsive heights either way. The
          iframe is sandboxed (allow-scripts, NO allow-same-origin) so a hostile
          .html in the DB-controlled article.image can't reach the parent page,
          our origin, cookies, top-navigation, or popups. */}
      <div className="w-full mb-12">
        {isHtmlEmbed(article.image) ? (
          <iframe
            src={article.image!}
            title={article.title}
            className="w-full h-[220px] sm:h-[380px] md:h-[500px] block border-0"
            loading="eager"
            scrolling="no"
            sandbox="allow-scripts"
            style={{ pointerEvents: 'none' }}
          />
        ) : (
          <img
            src={imgResized(article.image || '/images/default-article.jpg', 1280)}
            alt={article.title}
            className="w-full h-[220px] sm:h-[380px] md:h-[500px] object-cover"
            width={1200}
            height={500}
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        )}
      </div>

      {/* Article Content */}
      <div className="container pb-24">
        <div className="max-w-3xl mx-auto">
          <div className="prose prose-lg max-w-none">
            <Suspense fallback={<MarkdownSkeleton />}>
              <MarkdownBody
                components={{
                  h2: ({ node, ...props }) => <h2 className="text-3xl font-bold mt-12 mb-6" {...props} />,
                  h3: ({ node, ...props }) => <h3 className="text-xl font-bold mt-8 mb-3 text-gray-900 border-b border-gray-200 pb-2" {...props} />,
                  p: ({ node, children, ...props }) => (
                    <p className="text-lg leading-relaxed mb-6 text-gray-700" {...props}>
                      {transformInlineChildren(children, tickerIndex)}
                    </p>
                  ),
                  blockquote: ({ node, children, ...props }) => (
                    <blockquote className="border-l-4 border-[#00D26A] pl-6 italic my-8 text-gray-600 bg-gray-50 py-4 pr-4" {...props}>
                      {transformInlineChildren(children, tickerIndex)}
                    </blockquote>
                  ),
                  ul: ({ node, ...props }) => <ul className="list-disc list-inside mb-6 space-y-2 text-gray-700 text-base" {...props} />,
                  ol: ({ node, ...props }) => <ol className="list-decimal list-inside mb-6 space-y-2 text-gray-700 text-base" {...props} />,
                  li: ({ node, children, ...props }) => (
                    <li className="leading-relaxed" {...props}>
                      {transformInlineChildren(children, tickerIndex)}
                    </li>
                  ),
                  hr: ({ node, ...props }) => <hr className="my-8 border-t border-gray-200" {...props} />,
                  table: ({ node, ...props }) => (
                    <div className="overflow-x-auto my-8">
                      <table className="min-w-full border-collapse border border-black" {...props} />
                    </div>
                  ),
                  thead: ({ node, ...props }) => <thead className="bg-gray-100" {...props} />,
                  th: ({ node, ...props }) => (
                    <th className="border border-black px-4 py-3 text-left font-bold" {...props} />
                  ),
                  td: ({ node, ...props }) => (
                    <td className="border border-black px-4 py-3" {...props} />
                  ),
                  a: ({ node, ...props }) => (
                    <a className="text-[#00D26A] underline underline-offset-2 hover:text-[#00b85c]" target="_blank" rel="noopener noreferrer" {...props} />
                  ),
                  strong: ({ node, ...props }) => <strong className="font-bold text-gray-900" {...props} />,
                }}
              >
                {article.content || ''}
              </MarkdownBody>
            </Suspense>
          </div>
        </div>
      </div>

      {/* Related Articles */}
      {relatedArticles.length > 0 && (
        <div className="bg-gray-50 py-16">
          <div className="container">
            <h2 className="text-3xl font-bold mb-8">Related Articles</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedArticles.map((related) => (
                <Link key={related.id} href={`/news/${related.slug}`}>
                  <div className="bg-white rounded-none overflow-hidden border border-black hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px] transition-all cursor-pointer">
                    <img
                      src={imgResized(posterFor(related.image, '/images/default-article.jpg'), 400)}
                      alt={related.title}
                      className="w-full h-48 object-cover"
                      width={400}
                      height={192}
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="p-6">
                      <Badge className="mb-3">{related.category}</Badge>
                      <h3 className="text-xl font-bold mb-3 line-clamp-2">
                        {related.title}
                      </h3>
                      <p className="text-gray-600 text-sm line-clamp-2 mb-4">
                        {related.excerpt}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>{related.publishedAt ? new Date(related.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</span>
                        <span>{related.readTime}</span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { Link, useParams } from "wouter";
import { ArrowLeft } from "lucide-react";
import Header from "../components/Header";
import { trpc } from "../lib/trpc";
import { lazy, Suspense, useEffect } from "react";
import FAQAccordion from "../components/FAQAccordion";
import { cleanArticleContent } from "../utils/cleanArticleContent";
import { updateSEO } from "@/lib/seo";

const MarkdownBody = lazy(() => import("@/components/content/MarkdownBody"));
const MarkdownSkeleton = lazy(() => import("@/components/content/MarkdownSkeleton"));

export default function DatabankArticle() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "";

  const { data: article, isLoading } = trpc.databank.getBySlug.useQuery({ slug });

  // Update page title and meta tags
  useEffect(() => {
    if (!article) return;
    updateSEO({
      title: `${article.title} | Stablecoin Intelligence Databank`,
      description: article.excerpt.substring(0, 160),
      type: "article",
      url: `https://example.com/knowledge/databank/${article.slug}`,
      publishedTime: article.publishedAt || undefined,
      modifiedTime: article.updatedAt || undefined,
    });
  }, [article]);

  // Add JSON-LD structured data for SEO
  useEffect(() => {
    if (!article) return;

    const structuredData = {
      "@context": "https://schema.org",
      "@graph": [
        // Article schema
        {
          "@type": "Article",
          "headline": article.title,
          "description": article.excerpt,
          "author": {
            "@type": "Organization",
            "name": article.author
          },
          "publisher": {
            "@type": "Organization",
            "name": "Stablecoin Intelligence",
            "url": "https://example.com"
          },
          "datePublished": article.publishedAt,
          "dateModified": article.updatedAt
        },
        // BreadcrumbList schema
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "name": "Home",
              "item": "https://example.com"
            },
            {
              "@type": "ListItem",
              "position": 2,
              "name": "Knowledge Center",
              "item": "https://example.com/knowledge"
            },
            {
              "@type": "ListItem",
              "position": 3,
              "name": "Databank",
              "item": "https://example.com/knowledge/databank"
            },
            {
              "@type": "ListItem",
              "position": 4,
              "name": article.title,
              "item": `https://example.com/knowledge/databank/${article.slug}`
            }
          ]
        }
      ]
    };

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify(structuredData);
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
    };
  }, [article]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <div className="inline-block w-12 h-12 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
            <p className="mt-4 text-gray-600">Loading article...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-4">Article Not Found</h1>
            <p className="text-gray-600 mb-8">The article you're looking for doesn't exist.</p>
            <Link href="/knowledge/databank">
              <button className="px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800">
                Browse Databank
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />
      
      {/* Breadcrumbs */}
      <nav className="pt-16 sm:pt-28 md:pt-36 pb-4 border-b border-black">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Link href="/" className="hover:text-black">Home</Link>
              <span>/</span>
              <Link href="/knowledge" className="hover:text-black">Knowledge Center</Link>
              <span>/</span>
              <Link href="/knowledge/databank" className="hover:text-black">Databank</Link>
              <span>/</span>
              <span className="text-black font-semibold">{article.title}</span>
            </div>
          </div>
        </div>
      </nav>

      {/* Article Content */}
      <article className="py-12">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <Link href="/knowledge/databank">
              <button className="flex items-center gap-2 text-gray-600 hover:text-black mb-8 transition">
                <ArrowLeft size={20} />
                Back to Databank
              </button>
            </Link>

            {/* Header */}
            <header className="mb-12">
              <div className="flex items-start justify-between mb-4">
                <h1 className="text-4xl md:text-5xl font-bold">{article.title}</h1>
                <span className="px-4 py-2 bg-[#00D26A] text-black border border-black rounded-none text-sm font-bold uppercase whitespace-nowrap ml-4">
                  {article.category}
                </span>
              </div>
              <div className="flex items-center gap-4 text-gray-600">
                <span>{article.author}</span>
                {article.readTime && (
                  <>
                    <span>•</span>
                    <span>{article.readTime}</span>
                  </>
                )}
              </div>
            </header>

            {/* Excerpt */}
            <section className="mb-12">
              <div className="p-6 bg-gray-50 border-l-2 border-gray-300">
                <p className="text-lg leading-relaxed text-gray-700">{article.excerpt}</p>
              </div>
            </section>

            {/* Full Content (Markdown) */}
            {article.content && (
              <section className="mb-12">
                <div className="prose prose-lg max-w-none prose-headings:font-bold prose-h2:text-2xl prose-h2:mt-8 prose-h2:mb-4 prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-3 prose-p:text-gray-700 prose-p:leading-relaxed prose-p:mb-4 prose-ul:list-disc prose-ul:ml-6 prose-ul:mb-4 prose-ol:list-decimal prose-ol:ml-6 prose-ol:mb-4 prose-li:mb-2 prose-strong:font-semibold prose-strong:text-black prose-a:text-[#00D26A] prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-4 prose-blockquote:border-black prose-blockquote:pl-6 prose-blockquote:py-4 prose-blockquote:bg-gray-50 prose-blockquote:not-italic prose-blockquote:text-gray-900 prose-blockquote:font-medium prose-code:bg-gray-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-code:font-mono prose-pre:bg-gray-900 prose-pre:text-white prose-pre:p-4 prose-pre:rounded-none prose-pre:overflow-x-auto prose-table:border prose-table:border-black prose-th:border prose-th:border-black prose-th:bg-gray-100 prose-th:p-3 prose-th:font-bold prose-td:border prose-td:border-gray-300 prose-td:p-3">
                  <Suspense fallback={<MarkdownSkeleton />}>
                    <MarkdownBody>
                      {cleanArticleContent(article.content, article.title)}
                    </MarkdownBody>
                  </Suspense>
                </div>
              </section>
            )}

            {/* FAQ Accordion */}
            {article.faqData && (
              <FAQAccordion items={article.faqData as Array<{question: string; answer: string}>} />
            )}

            {/* Related Articles */}
            {article.relatedArticles && (article.relatedArticles as Array<{slug: string; title: string}>).length > 0 && (
              <section className="mt-16">
                <h2 className="text-3xl font-bold mb-8">Related Articles</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {(article.relatedArticles as Array<{slug: string; title: string}>).map((related) => (
                    <Link key={related.slug} href={`/knowledge/databank/${related.slug}`}>
                      <div className="border border-black rounded-none p-6 bg-white hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] transition-all cursor-pointer h-full flex flex-col">
                        <h3 className="text-lg font-bold mb-3">{related.title}</h3>
                        <span className="text-[#00D26A] font-semibold hover:underline mt-auto">
                          Read article →
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* CTA */}
            <section className="mt-16 p-8 bg-gray-50 border border-black rounded-none">
              <h3 className="text-2xl font-bold mb-4">Learn More</h3>
              <p className="text-gray-700 mb-6">
                Explore our comprehensive guides and articles to deepen your understanding of stablecoins and programmable money.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link href="/knowledge">
                  <button className="px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800 transition">
                    Browse Knowledge Center
                  </button>
                </Link>
                <Link href="/news">
                  <button className="px-6 py-3 bg-white text-black border border-black rounded-none font-semibold hover:bg-gray-100 transition">
                    Read Latest News
                  </button>
                </Link>
              </div>
            </section>
          </div>
        </div>
      </article>
    </div>
  );
}

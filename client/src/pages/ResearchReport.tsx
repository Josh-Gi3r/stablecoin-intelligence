import { Link, useParams } from "wouter";
import { ArrowLeft, Calendar } from "lucide-react";
import Header from "../components/Header";
import { trpc } from "../lib/trpc";
import { lazy, Suspense, useEffect } from "react";
import { updateSEO } from "@/lib/seo";

const MarkdownBody = lazy(() => import("@/components/content/MarkdownBody"));
const MarkdownSkeleton = lazy(() => import("@/components/content/MarkdownSkeleton"));

export default function ResearchReport() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "";

  const { data: report, isLoading } = trpc.research.getBySlug.useQuery({ slug });

  // Update page title and meta tags
  useEffect(() => {
    if (!report) return;
    updateSEO({
      title: `${report.title} | Stablecoin Intelligence Research`,
      description: report.excerpt.substring(0, 160),
      type: "article",
      url: `https://example.com/knowledge/research/${report.slug}`,
      publishedTime: (report.publishDate as string | null) || (report.publishedAt as string | null) || undefined,
      modifiedTime: (report.updatedAt as string | null) || undefined,
    });
  }, [report]);

  // Add JSON-LD structured data for SEO
  useEffect(() => {
    if (!report) return;

    const structuredData = {
      "@context": "https://schema.org",
      "@graph": [
        // Article schema (use Article instead of non-standard "Report")
        {
          "@type": "Article",
          "headline": report.title,
          "description": report.excerpt,
          "author": {
            "@type": "Organization",
            "name": report.author
          },
          "publisher": {
            "@type": "Organization",
            "name": "Stablecoin Intelligence",
            "url": "https://example.com"
          },
          "datePublished": report.publishDate || report.publishedAt,
          "dateModified": report.updatedAt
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
              "name": "Research",
              "item": "https://example.com/knowledge/research"
            },
            {
              "@type": "ListItem",
              "position": 4,
              "name": report.title,
              "item": `https://example.com/knowledge/research/${report.slug}`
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
  }, [report]);

  // Format date for display
  const formatDate = (dateString: string | null) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <div className="inline-block w-12 h-12 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
            <p className="mt-4 text-gray-600">Loading report...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-4">Report Not Found</h1>
            <p className="text-gray-600 mb-8">The research report you're looking for doesn't exist.</p>
            <Link href="/knowledge/research">
              <button className="px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800">
                Browse Research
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
              <Link href="/knowledge/research" className="hover:text-black">Research</Link>
              <span>/</span>
              <span className="text-black font-semibold">{report.title}</span>
            </div>
          </div>
        </div>
      </nav>

      {/* Report Content */}
      <article className="py-12">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <Link href="/knowledge/research">
              <button className="flex items-center gap-2 text-gray-600 hover:text-black mb-8 transition">
                <ArrowLeft size={20} />
                Back to Research
              </button>
            </Link>

            {/* Header */}
            <header className="mb-12">
              <div className="flex items-center gap-3 mb-4">
                <span className="px-4 py-2 bg-[#00D26A] text-black border border-black rounded-none text-sm font-bold uppercase">
                  {report.reportType}
                </span>
                <span className="px-4 py-2 bg-gray-100 border border-black rounded-none text-sm font-semibold uppercase">
                  {report.category}
                </span>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold mb-4">{report.title}</h1>
              <div className="flex flex-wrap items-center gap-4 text-gray-600">
                <span>{report.author}</span>
                {report.publishDate && (
                  <>
                    <span>•</span>
                    <div className="flex items-center gap-2">
                      <Calendar size={16} />
                      <span>{formatDate(report.publishDate)}</span>
                    </div>
                  </>
                )}
                {report.readTime && (
                  <>
                    <span>•</span>
                    <span>{report.readTime}</span>
                  </>
                )}
              </div>
            </header>

            {/* Excerpt */}
            <section className="mb-12">
              <div className="p-6 bg-gray-50 border-l-4 border-[#00D26A]">
                <p className="text-lg leading-relaxed">{report.excerpt}</p>
              </div>
            </section>

            {/* Full Content (Markdown) */}
            {report.content && (
              <section className="mb-12">
                <div className="prose prose-lg max-w-none prose-headings:font-bold prose-h2:text-2xl prose-h2:mt-8 prose-h2:mb-4 prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-3 prose-p:text-gray-700 prose-p:leading-relaxed prose-p:mb-4 prose-ul:list-disc prose-ul:ml-6 prose-ul:mb-4 prose-ol:list-decimal prose-ol:ml-6 prose-ol:mb-4 prose-li:mb-2 prose-strong:font-semibold prose-strong:text-black prose-a:text-[#00D26A] prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-4 prose-blockquote:border-[#00D26A] prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-gray-600 prose-code:bg-gray-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-code:font-mono prose-pre:bg-gray-900 prose-pre:text-white prose-pre:p-4 prose-pre:rounded-none prose-pre:overflow-x-auto prose-table:border prose-table:border-black prose-th:border prose-th:border-black prose-th:bg-gray-100 prose-th:p-3 prose-th:font-bold prose-td:border prose-td:border-gray-300 prose-td:p-3">
                  <Suspense fallback={<MarkdownSkeleton />}>
                    <MarkdownBody>{report.content}</MarkdownBody>
                  </Suspense>
                </div>
              </section>
            )}

            {/* CTA */}
            <section className="mt-16 p-8 bg-gradient-to-r from-gray-50 to-gray-100 border border-black rounded-none">
              <h3 className="text-2xl font-bold mb-4">Stay Informed</h3>
              <p className="text-gray-700 mb-6">
                Get access to the latest market intelligence and research reports on stablecoins and programmable money.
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

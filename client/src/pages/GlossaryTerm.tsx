import { useParams, Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import Header from "../components/Header";
import { trpc } from "../lib/trpc";
import { lazy, Suspense, useEffect } from "react";
import FAQAccordion from "../components/FAQAccordion";
import { updateSEO } from "@/lib/seo";

const MarkdownBody = lazy(() => import("@/components/content/MarkdownBody"));
const MarkdownSkeleton = lazy(() => import("@/components/content/MarkdownSkeleton"));

export default function GlossaryTerm() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "";

  const { data: term, isLoading } = trpc.glossary.getBySlug.useQuery({ slug });
  const { data: relatedTerms } = trpc.glossary.getRelated.useQuery(
    { slug },
    { enabled: !!slug }
  );

  // Update page title and meta tags
  useEffect(() => {
    if (!term) return;
    const rawDef = term.definition.replace(/[#*`\n]/g, ' ').trim();
    const shortDesc = rawDef.length > 150 ? rawDef.substring(0, 150).trim() + '...' : rawDef;
    updateSEO({
      title: `What is ${term.term}? Definition & Explanation | Stablecoin Intelligence`,
      description: shortDesc,
      keywords: `what is ${term.term}, ${term.term} explained, ${term.category?.replace('_', ' ')} terms, stablecoin glossary, USDT vs USDC, PayFi explained`,
      url: `https://example.com/knowledge/glossary/${term.slug}`,
    });
  }, [term]);

  // Add JSON-LD structured data for SEO/GEO
  useEffect(() => {
    if (!term) return;

    const clean = (s: string) => String(s).replace(/[#*`>]/g, '').replace(/\s+/g, ' ').trim();
    const termUrl = `https://example.com/knowledge/glossary/${term.slug}`;
    const glossaryUrl = "https://example.com/knowledge/glossary";
    const structuredData = {
      "@context": "https://schema.org",
      "@graph": [
        // DefinedTerm schema — Stablecoin Intelligence's definition, citeable by AI/search
        {
          "@type": "DefinedTerm",
          "@id": termUrl,
          "name": term.term,
          "description": clean(term.definition),
          "url": termUrl,
          "inDefinedTermSet": {
            "@type": "DefinedTermSet",
            "name": "Stablecoin Intelligence Stablecoin Glossary",
            "url": glossaryUrl
          }
        },
        // FAQPage schema
        {
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": `What is ${term.term}?`,
              "acceptedAnswer": {
                "@type": "Answer",
                "text": clean(term.definition)
              }
            },
            term.mechanics ? {
              "@type": "Question",
              "name": `How does ${term.term} work?`,
              "acceptedAnswer": {
                "@type": "Answer",
                "text": clean(term.mechanics)
              }
            } : null
          ].filter(Boolean)
        },
        // BreadcrumbList schema
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://example.com" },
            { "@type": "ListItem", "position": 2, "name": "Glossary", "item": glossaryUrl },
            { "@type": "ListItem", "position": 3, "name": term.term, "item": termUrl }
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
  }, [term]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <div className="inline-block w-12 h-12 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
            <p className="mt-4 text-gray-600">Loading definition...</p>
          </div>
        </div>
  
      </div>
    );
  }

  if (!term) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-[53px] sm:pt-[53px]">
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-4">Term Not Found</h1>
            <p className="text-gray-600 mb-8">The glossary term you're looking for doesn't exist.</p>
            <Link href="/knowledge/glossary">
              <button className="px-6 py-3 bg-black text-white border-2 border-black rounded-none font-semibold hover:bg-gray-800">
                Browse Glossary
              </button>
            </Link>
          </div>
        </div>
  
      </div>
    );
  }

  const relatedTermsList = term.relatedTerms ? JSON.parse(term.relatedTerms) : [];

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />
      
      {/* Breadcrumbs */}
      <nav className="pt-16 sm:pt-28 md:pt-36 pb-4 border-b-2 border-gray-200">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Link href="/" className="hover:text-black">Home</Link>
              <span>/</span>
              <Link href="/knowledge" className="hover:text-black">Knowledge Center</Link>
              <span>/</span>
              <Link href="/knowledge/glossary" className="hover:text-black">Glossary</Link>
              <span>/</span>
              <span className="text-black font-semibold">{term.term}</span>
            </div>
          </div>
        </div>
      </nav>

      {/* Term Content */}
      <article className="py-12">
        <div className="container">
          <div className="max-w-4xl mx-auto">
            <Link href="/knowledge/glossary">
              <button className="flex items-center gap-2 text-gray-600 hover:text-black mb-8 transition">
                <ArrowLeft size={20} />
                Back to Glossary
              </button>
            </Link>

            {/* Header */}
            <header className="mb-12">
              <div className="flex items-start justify-between mb-4">
                <h1 className="text-4xl md:text-5xl font-bold">{term.term}</h1>
                <span className="px-4 py-2 bg-gray-100 border-2 border-black rounded-none text-sm font-semibold uppercase whitespace-nowrap ml-4">
                  {term.category.replace('_', ' ')}
                </span>
              </div>
            </header>

            {/* Definition */}
            <section className="mb-12">
              <h2 className="text-2xl font-bold mb-4">What is {term.term}?</h2>
              <div className="p-6 bg-gray-50 border-l-4 border-[#00D26A]">
                <div className="text-lg leading-relaxed prose prose-lg max-w-none">
                  <Suspense fallback={<MarkdownSkeleton />}>
                    <MarkdownBody allowHtml={false}>{term.definition}</MarkdownBody>
                  </Suspense>
                </div>
              </div>
            </section>

            {/* FAQ Accordion */}
            {term.faqData && term.faqData.length > 0 && (
              <FAQAccordion items={term.faqData} />
            )}

            {/* Full Content (Markdown) - FAQ section filtered out */}
            {term.fullContent && (() => {
              // Remove FAQ section (### Question? format) from fullContent to avoid duplication
              const contentWithoutFAQ = term.fullContent.replace(/###\s+.+?\?[\s\S]+?(?=###|$)/g, '').trim();
              return contentWithoutFAQ ? (
                <section className="mb-12">
                  <div className="prose prose-lg max-w-none prose-headings:font-bold prose-h2:text-2xl prose-h2:mt-8 prose-h2:mb-4 prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-3 prose-p:text-gray-700 prose-p:leading-relaxed prose-p:mb-4 prose-ul:list-disc prose-ul:ml-6 prose-ul:mb-4 prose-ol:list-decimal prose-ol:ml-6 prose-ol:mb-4 prose-li:mb-2 prose-strong:font-semibold prose-strong:text-black prose-a:text-[#00D26A] prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-4 prose-blockquote:border-[#00D26A] prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-gray-600 prose-code:bg-gray-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-code:font-mono prose-pre:bg-gray-900 prose-pre:text-white prose-pre:p-4 prose-pre:rounded-none prose-pre:overflow-x-auto prose-table:border-2 prose-table:border-black prose-th:border-2 prose-th:border-black prose-th:bg-gray-100 prose-th:p-3 prose-th:font-bold prose-td:border prose-td:border-gray-300 prose-td:p-3">
                    <Suspense fallback={<MarkdownSkeleton />}>
                      <MarkdownBody>{contentWithoutFAQ}</MarkdownBody>
                    </Suspense>
                  </div>
                </section>
              ) : null;
            })()}

            {/* Related Terms */}
            {relatedTerms && relatedTerms.length > 0 && (
              <section className="mb-12">
                <h2 className="text-2xl font-bold mb-6">Related Terms</h2>
                <div className="grid md:grid-cols-2 gap-4">
                  {relatedTerms.map((related) => (
                    <Link key={related.id} href={`/knowledge/glossary/${related.slug}`}>
                      <div className="p-4 border-2 border-black rounded-none bg-white transition-all hover:shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:translate-x-[-2px] hover:translate-y-[-2px] cursor-pointer">
                        <h3 className="font-bold mb-2">{related.term}</h3>
                        <p className="text-sm text-gray-600 line-clamp-2">{related.definition}</p>
                        <div className="mt-2 text-[#00D26A] text-sm font-semibold">Read more →</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* CTA */}
            <section className="mt-16 p-8 bg-gradient-to-r from-gray-50 to-gray-100 border-2 border-black rounded-none">
              <h3 className="text-2xl font-bold mb-4">Learn More</h3>
              <p className="text-gray-700 mb-6">
                Explore our comprehensive guides and articles to deepen your understanding of stablecoins and programmable money.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link href="/knowledge">
                  <button className="px-6 py-3 bg-black text-white border-2 border-black rounded-none font-semibold hover:bg-gray-800 transition">
                    Browse Knowledge Center
                  </button>
                </Link>
                <Link href="/news">
                  <button className="px-6 py-3 bg-white text-black border-2 border-black rounded-none font-semibold hover:bg-gray-100 transition">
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

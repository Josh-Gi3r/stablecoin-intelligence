import { useState, useRef, useEffect } from 'react';
import { updateSEO, addStructuredData } from '@/lib/seo';
import { Link } from "wouter";
import { Search, BookOpen, FileText, BarChart3, ChevronRight, Clock, User, ChevronUp, ChevronDown, Database } from "lucide-react";
import Header from "@/components/Header";
import { trpc } from "@/lib/trpc";
import { PageTitle, SectionTitle } from "@/components/PageTitle";

// Fetch real glossary terms from database

// Learn articles, Knowledge articles, and Research reports will be added when real content is ready

export default function KnowledgeCenter() {
  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: "Stablecoin Knowledge Center - Guides, Research & Glossary | Stablecoin Intelligence",
      description: "Comprehensive stablecoin education hub. Learn about stablecoins, access research reports, explore our glossary, and discover market insights from Stablecoin Intelligence Research.",
      keywords: "stablecoin guide, stablecoin glossary, crypto research, stablecoin education, USDC guide, USDT guide",
      url: "https://example.com/knowledge",
      type: "website",
    });

    // Add CollectionPage structured data
    addStructuredData({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "name": "Stablecoin Knowledge Center",
      "description": "Comprehensive stablecoin education hub with guides, research, and glossary.",
      "url": "https://example.com/knowledge",
      "publisher": {
        "@type": "Organization",
        "name": "Stablecoin Intelligence",
        "logo": {
          "@type": "ImageObject",
          "url": "https://example.com/logo.png"
        }
      }
    });
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSection, setSelectedSection] = useState<string>("all");
  const [expandedTerm, setExpandedTerm] = useState<string | null>(null);
  const glossaryScrollRef = useRef<HTMLDivElement>(null);
  
  const scrollGlossary = (direction: 'up' | 'down') => {
    if (glossaryScrollRef.current) {
      const scrollAmount = 200; // pixels to scroll
      const currentScroll = glossaryScrollRef.current.scrollTop;
      glossaryScrollRef.current.scrollTo({
        top: direction === 'up' ? currentScroll - scrollAmount : currentScroll + scrollAmount,
        behavior: 'smooth'
      });
    }
  };
  
  // Fetch glossary terms from database
  const { data: glossaryTerms = [], isLoading: isLoadingGlossary, isError: isErrorGlossary, refetch: refetchGlossary } = trpc.glossary.getAll.useQuery();
  
  // Fetch databank articles and research reports from database
  const { data: databankArticles = [], isLoading: isLoadingDatabank, isError: isErrorDatabank, refetch: refetchDatabank } = trpc.databank.getAll.useQuery();
  const { data: researchReports = [], isLoading: isLoadingResearch, isError: isErrorResearch, refetch: refetchResearch } = trpc.research.getAll.useQuery();

  const knowledgeHasError = isErrorGlossary || isErrorDatabank || isErrorResearch;
  const retryKnowledge = () => { refetchGlossary(); refetchDatabank(); refetchResearch(); };

  const filteredGlossary = glossaryTerms.filter(item =>
    item.term.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.definition.toLowerCase().includes(searchQuery.toLowerCase())
  ).slice(0, 20); // Show first 20 terms in sidebar

  // Learn, Knowledge, and Research sections temporarily removed

  return (
    <div className="min-h-screen bg-white font-sans">
      <Header />
      {/* Hero Section */}
      <main className="container py-8 sm:py-12 pt-[53px] sm:pt-[53px]">
        {knowledgeHasError && (
          <div className="mb-6 border-2 border-black bg-white p-4 flex items-center justify-between gap-4">
            <p className="text-sm text-gray-700">Some knowledge content couldn't load.</p>
            <button
              type="button"
              onClick={retryKnowledge}
              className="text-xs font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-[#00D26A] hover:text-white transition px-3 py-1.5 shrink-0"
            >
              Try again
            </button>
          </div>
        )}
        <div className="mb-8 sm:mb-12 border-b border-black pb-8">
          <PageTitle 
            blackText="KNOWLEDGE"
            greenText="CENTER"
            subtitle="Your comprehensive resource for stablecoins, foreign exchange, money movement, and programmable finance."
            className="mb-8"
          />

          {/* Search Bar */}
          <div className="max-w-2xl">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                aria-label="Search the knowledge center"
                placeholder="Search glossary, guides, articles, and reports..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-4 border border-black rounded-none text-sm focus:outline-none focus:ring-2 focus:ring-[#00D26A]"
              />
            </div>

            {/* Filter Buttons */}
            <div className="flex gap-2 mt-4 flex-wrap">
              <button
                onClick={() => setSelectedSection("all")}
                className={`px-4 py-2 border border-black rounded-none text-sm font-semibold transition ${
                  selectedSection === "all" ? "bg-black text-white" : "bg-white text-black hover:bg-gray-100"
                }`}
              >
                All
              </button>
              <Link href="/knowledge/glossary">
                <button
                  className="px-4 py-2 border border-black rounded-none text-sm font-semibold transition bg-white text-black hover:bg-gray-100"
                >
                  Glossary
                </button>
              </Link>
              <Link href="/knowledge/databank">
                <button
                  className="px-4 py-2 border border-black rounded-none text-sm font-semibold transition bg-white text-black hover:bg-gray-100"
                >
                  Databank
                </button>
              </Link>
              <Link href="/knowledge/research">
                <button
                  className="px-4 py-2 border border-black rounded-none text-sm font-semibold transition bg-white text-black hover:bg-gray-100"
                >
                  Research
                </button>
              </Link>
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="py-12 flex flex-col lg:flex-row gap-8">
          {/* Left Sidebar - Glossary */}
          {(selectedSection === "all" || selectedSection === "glossary") && (
            <div className="lg:w-1/3">
              <div className="sticky top-24">
                <div className="mb-6">
                  <SectionTitle icon={<BookOpen size={28} className="text-black" />} text="GLOSSARY" />
                </div>
                {/* Up Arrow Button */}
                <button
                  onClick={() => scrollGlossary('up')}
                  className="w-full border border-black rounded-none bg-white hover:bg-[#00D26A] hover:text-black transition p-3 flex items-center justify-center mb-2"
                  aria-label="Scroll up"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                
                <div 
                  ref={glossaryScrollRef}
                  className="border border-black rounded-none bg-gray-50 max-h-[400px] overflow-y-auto scrollbar-hide"
                  style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                  {isLoadingGlossary ? (
                    <div className="px-4 py-8 text-center text-gray-500">
                      <div className="inline-block w-8 h-8 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
                      <p className="mt-2 text-sm">Loading glossary...</p>
                    </div>
                  ) : filteredGlossary.length === 0 ? (
                    <div className="px-4 py-8 text-center text-gray-500">
                      <p className="text-sm">No glossary terms found.</p>
                    </div>
                  ) : (
                    filteredGlossary.map((item) => (
                      <div key={item.id} className="border-b border-black last:border-b-0">
                        <Link href={`/knowledge/glossary/${item.slug}`}>
                          <button
                            className="w-full px-4 py-3 text-left hover:bg-white transition flex items-center justify-between group"
                          >
                            <span className="font-semibold text-sm">{item.term}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </Link>
                      </div>
                    ))
                  )}
                  <div className="border-t border-black bg-white">
                    <Link href="/knowledge/glossary">
                      <button className="w-full px-4 py-3 text-center text-sm font-semibold text-[#00D26A] hover:bg-gray-50 transition">
                        View All Terms →
                      </button>
                    </Link>
                  </div>
                </div>
                
                {/* Down Arrow Button */}
                <button
                  onClick={() => scrollGlossary('down')}
                  className="w-full border border-black rounded-none bg-white hover:bg-[#00D26A] hover:text-black transition p-3 flex items-center justify-center mt-2"
                  aria-label="Scroll down"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* Right Content Area - Databank & Research */}
          <div className={selectedSection === "glossary" ? "hidden" : "lg:w-2/3 flex-1"}>
            {/* Databank Section */}
            <div className="mb-12">
              <div className="flex items-center justify-between mb-4">
                <SectionTitle icon={<Database size={28} className="text-black" />} text="Stablecoin Intelligence DATABANK" />
                <Link href="/knowledge/databank">
                  <button className="text-[#00D26A] hover:underline font-semibold text-sm">
                    View All Articles →
                  </button>
                </Link>
              </div>
              <p className="text-gray-600 mb-6">Comprehensive educational guides on stablecoins, payments, and trading strategies.</p>
              
              {isLoadingDatabank ? (
                <div className="text-center py-8">
                  <div className="inline-block w-8 h-8 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
                  <p className="mt-2 text-sm text-gray-500">Loading articles...</p>
                </div>
              ) : databankArticles && databankArticles.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {databankArticles.slice(0, 3).map((article) => (
                    <Link key={article.id} href={`/knowledge/databank/${article.slug}`}>
                      <div className="border border-black rounded-none bg-white hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] transition-all h-full">
                        <div className="p-4 border-b border-black">
                          <span className="px-2 py-1 bg-[#00D26A] text-black text-xs font-bold uppercase">{article.category}</span>
                          <h4 className="text-base font-bold mt-3 line-clamp-2">{article.title}</h4>
                        </div>
                        <div className="p-4">
                          <p className="text-sm text-gray-600 line-clamp-2">{article.excerpt}</p>
                          {article.readTime && (
                            <p className="text-xs text-gray-500 mt-2">{article.readTime}</p>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <p className="text-sm">No articles available yet.</p>
                </div>
              )}
            </div>

            {/* Research Section */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-4">
                <SectionTitle icon={<BarChart3 size={28} className="text-black" />} text="RESEARCH LAB" />

              </div>
              <p className="text-gray-600 mb-6">Data-driven market analysis, regulatory updates, and institutional-grade research reports.</p>
              
              <div className="border-2 border-dashed border-gray-300 rounded-none bg-gray-50 p-8 text-center">
                <div className="mb-4 flex justify-center">
                  <BarChart3 size={64} className="text-gray-400" />
                </div>
                <h3 className="text-xl font-bold mb-2">Research Reports Coming Soon</h3>
                <p className="text-gray-600 mb-4">We're preparing institutional-grade research reports on stablecoin markets, regulatory developments, and cross-border payment trends.</p>
                <p className="text-sm text-gray-500">Check back soon for our first reports.</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

import { lazy, Suspense, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Search, ArrowLeft } from "lucide-react";
import Header from "../components/Header";

import { trpc } from "../lib/trpc";
import { updateSEO, addStructuredData, getOrganizationSchema, getBreadcrumbSchema, getCollectionPageSchema } from '@/lib/seo';

const MarkdownBody = lazy(() => import("@/components/content/MarkdownBody"));
const MarkdownSkeleton = lazy(() => import("@/components/content/MarkdownSkeleton"));

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

type GlossaryCategory = "all" | "fx_trading" | "currency" | "payments" | "stablecoins" | "blockchain" | "regulatory";

const CATEGORIES: { id: GlossaryCategory; label: string }[] = [
  { id: "all", label: "All Terms" },
  { id: "fx_trading", label: "FX & Trading" },
  { id: "currency", label: "Currency" },
  { id: "payments", label: "Payments" },
  { id: "stablecoins", label: "Stablecoins" },
  { id: "blockchain", label: "Blockchain" },
  { id: "regulatory", label: "Regulatory" },
];

export default function Glossary() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<GlossaryCategory>("all");
  const [location] = useLocation();

  // SEO optimization
  useEffect(() => {
    updateSEO({
      title: 'Stablecoin & Crypto Glossary | Stablecoin Intelligence Knowledge Base',
      description: 'Plain-English definitions for 591+ stablecoin, DeFi, and payments terms. What is USDC, USDT, PayFi, MiCA, CBDC — explained simply.',
      keywords: 'what is USDC, USDT explained, PayFi explained, what is a stablecoin, MiCA regulation explained, CBDC vs stablecoin, stablecoin glossary',
      url: 'https://example.com/glossary',
      type: 'website',
    });
    addStructuredData([
      getCollectionPageSchema({
        name: 'Stablecoin & Crypto Glossary',
        description: 'Comprehensive glossary of 591+ stablecoin, DeFi, FX, payments, and blockchain terms. Authoritative definitions written by Stablecoin Intelligence Research.',
        url: 'https://example.com/glossary',
      }),
      getBreadcrumbSchema([
        { name: 'Stablecoin Intelligence', url: 'https://example.com' },
        { name: 'Glossary', url: 'https://example.com/glossary' },
      ]),
      getOrganizationSchema(),
    ]);
  }, []);

  // Parse URL params for category filter
  useEffect(() => {
    const params = new URLSearchParams(location.split('?')[1]);
    const category = params.get('category') as GlossaryCategory | null;
    if (category) {
      setSelectedCategory(category);
    }
  }, [location]);

  // Fetch all glossary terms
  const { data: terms, isLoading, isError, refetch } = trpc.glossary.getAll.useQuery({
    category: selectedCategory === "all" ? undefined : selectedCategory,
  });

  // Filter terms based on search and letter
  const filteredTerms = terms?.filter(term => {
    const matchesSearch = term.term.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         term.definition.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesLetter = !selectedLetter || term.term.toUpperCase().startsWith(selectedLetter);
    return matchesSearch && matchesLetter;
  }) || [];

  // Group terms by first letter
  const groupedTerms = filteredTerms.reduce((acc: Record<string, typeof filteredTerms>, term) => {
    const firstLetter = term.term[0].toUpperCase();
    if (!acc[firstLetter]) {
      acc[firstLetter] = [];
    }
    acc[firstLetter].push(term);
    return acc;
  }, {});

  // Get letters that have terms
  const availableLetters = new Set(
    filteredTerms.map(term => term.term[0].toUpperCase())
  );

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />
      
      {/* Hero Section */}
      <section className="pt-[53px] sm:pt-[53px] pb-12 bg-gradient-to-b from-gray-50 to-white">
        <div className="container">
          <div className="max-w-6xl mx-auto">
            <Link href="/knowledge">
              <button className="flex items-center gap-2 text-gray-600 hover:text-black mb-6 transition">
                <ArrowLeft size={20} />
                Back to Knowledge Center
              </button>
            </Link>
            
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold mb-6">
              STABLECOIN <span className="text-[#00D26A]">GLOSSARY</span>
            </h1>
            <p className="text-lg sm:text-xl text-gray-600 mb-8 max-w-3xl">
              Canonical definitions for every term in the stablecoin, FX, and programmable money ecosystem.
            </p>
            
            {/* Search Bar */}
            <div className="max-w-2xl relative mb-6">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                aria-label="Search glossary terms and definitions"
                placeholder="Search terms and definitions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-4 text-base border border-black rounded-none focus:ring-0 focus:border-[#00D26A]"
              />
            </div>

            {/* Category Filters */}
            <div className="flex flex-wrap gap-2 mb-6">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 border border-black rounded-none text-sm font-semibold transition ${
                    selectedCategory === cat.id
                      ? "bg-black text-white"
                      : "bg-white text-black hover:bg-gray-100"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Alphabet Navigation */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedLetter(null)}
                className={`w-10 h-10 border border-black rounded-none font-bold text-sm transition ${
                  selectedLetter === null
                    ? "bg-[#00D26A] text-white border-[#00D26A]"
                    : "bg-white text-black hover:bg-gray-100"
                }`}
              >
                All
              </button>
              {ALPHABET.map(letter => (
                <button
                  key={letter}
                  onClick={() => setSelectedLetter(letter)}
                  disabled={!availableLetters.has(letter)}
                  className={`w-10 h-10 border border-black rounded-none font-bold text-sm transition ${
                    selectedLetter === letter
                      ? "bg-[#00D26A] text-white border-[#00D26A]"
                      : availableLetters.has(letter)
                      ? "bg-white text-black hover:bg-gray-100"
                      : "bg-gray-100 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  {letter}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Terms List */}
      <section className="py-12">
        <div className="container">
          <div className="max-w-6xl mx-auto">
            {isLoading ? (
              <div className="text-center py-12">
                <div className="inline-block w-8 h-8 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-600">Loading glossary terms...</p>
              </div>
            ) : isError && filteredTerms.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600 mb-4">Couldn't load the glossary.</p>
                <button
                  onClick={() => refetch()}
                  className="px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800"
                >
                  Try again
                </button>
              </div>
            ) : filteredTerms.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600">No terms found matching your search.</p>
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedLetter(null);
                    setSelectedCategory("all");
                  }}
                  className="mt-4 px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="space-y-12">
                {Object.keys(groupedTerms).sort().map(letter => (
                  <div key={letter} id={`letter-${letter}`}>
                    <h2 className="text-4xl font-bold mb-6 text-[#00D26A]">{letter}</h2>
                    <div className="grid gap-6">
                      {groupedTerms[letter].map(term => (
                        <Link key={term.id} href={`/knowledge/glossary/${term.slug}`}>
                          <div className="p-6 border border-black rounded-none bg-white transition-all hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px] cursor-pointer">
                            <div className="flex items-start justify-between mb-3">
                              <h3 className="text-2xl font-bold">{term.term}</h3>
                              <span className="px-3 py-1 bg-gray-100 border border-black rounded-none text-xs font-semibold uppercase">
                                {term.category.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="text-gray-700 leading-relaxed prose prose-sm max-w-none">
                              <Suspense fallback={<MarkdownSkeleton />}>
                                <MarkdownBody allowHtml={false}>{term.definition}</MarkdownBody>
                              </Suspense>
                            </div>
                            <div className="mt-4 text-[#00D26A] font-semibold">
                              Read full definition →
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>


    </div>
  );
}

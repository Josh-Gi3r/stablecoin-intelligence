import { useState } from "react";
import { Link } from "wouter";
import { Search, ArrowLeft } from "lucide-react";
import Header from "../components/Header";
import { trpc } from "../lib/trpc";

const CATEGORIES = [
  { id: "all", label: "All Articles" },
  { id: "Stablecoins", label: "Stablecoins" },
  { id: "Payments", label: "Payments" },
  { id: "Trading", label: "Trading" },
  { id: "FX", label: "FX" },
  { id: "Blockchain", label: "Blockchain" },
  { id: "Regulatory", label: "Regulatory" },
];

export default function Databank() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  // Fetch all databank articles
  const { data: articles, isLoading } = trpc.databank.getAll.useQuery();

  // Filter articles based on search and category
  const filteredArticles = articles?.filter(article => {
    const matchesSearch = article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         article.excerpt.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === "all" || article.category === selectedCategory;
    return matchesSearch && matchesCategory;
  }) || [];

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
              Stablecoin Intelligence <span className="text-[#00D26A]">DATABANK</span>
            </h1>
            <p className="text-lg sm:text-xl text-gray-600 mb-8 max-w-3xl">
              Comprehensive educational guides on stablecoins, payments, and trading strategies.
            </p>
            
            {/* Search Bar */}
            <div className="max-w-2xl relative mb-6">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                aria-label="Search databank articles"
                placeholder="Search articles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-4 text-base border border-black rounded-none focus:ring-0 focus:border-[#00D26A]"
              />
            </div>

            {/* Category Filters */}
            <div className="flex flex-wrap gap-2">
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
          </div>
        </div>
      </section>

      {/* Articles Grid */}
      <section className="py-12">
        <div className="container">
          <div className="max-w-6xl mx-auto">
            {isLoading ? (
              <div className="text-center py-12">
                <div className="inline-block w-8 h-8 border-4 border-gray-300 border-t-[#00D26A] rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-600">Loading articles...</p>
              </div>
            ) : filteredArticles.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600">No articles found matching your search.</p>
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("all");
                  }}
                  className="mt-4 px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredArticles.map(article => (
                  <Link key={article.id} href={`/knowledge/databank/${article.slug}`}>
                    <div className="h-full p-6 border border-black rounded-none bg-white transition-all hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:translate-x-[-4px] hover:translate-y-[-4px] cursor-pointer">
                      <div className="mb-3">
                        <span className="px-3 py-1 bg-[#00D26A] text-black text-xs font-bold uppercase">
                          {article.category}
                        </span>
                      </div>
                      <h3 className="text-xl font-bold mb-3 line-clamp-2">{article.title}</h3>
                      <p className="text-gray-700 leading-relaxed line-clamp-3 mb-4">
                        {article.excerpt}
                      </p>
                      {article.readTime && (
                        <p className="text-sm text-gray-500">{article.readTime}</p>
                      )}
                      <div className="mt-4 text-[#00D26A] font-semibold">
                        Read article →
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

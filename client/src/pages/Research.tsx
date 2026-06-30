import { useState } from "react";
import { Link } from "wouter";
import { Search, ArrowLeft, Calendar, BarChart3 } from "lucide-react";
import Header from "../components/Header";
import { trpc } from "../lib/trpc";

const REPORT_TYPES = [
  { id: "all", label: "All Reports" },
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "annual", label: "Annual" },
  { id: "special", label: "Special" },
];

export default function Research() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all");

  // Fetch all research reports
  const { data: reports, isLoading } = trpc.research.getAll.useQuery();

  // Filter reports based on search and type
  const filteredReports = reports?.filter(report => {
    const matchesSearch = report.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         report.excerpt.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === "all" || report.reportType === selectedType;
    return matchesSearch && matchesType;
  }) || [];

  // Format date for display
  const formatDate = (dateString: string | null) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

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
              RESEARCH <span className="text-[#00D26A]">LAB</span>
            </h1>
            <p className="text-lg sm:text-xl text-gray-600 mb-8 max-w-3xl">
              Data-driven market analysis, regulatory updates, and institutional-grade research reports.
            </p>
            
            {/* Search Bar */}
            <div className="max-w-2xl relative mb-6">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                aria-label="Search research reports"
                placeholder="Search research reports..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-4 text-base border border-black rounded-none focus:ring-0 focus:border-[#00D26A]"
              />
            </div>

            {/* Report Type Filters */}
            <div className="flex flex-wrap gap-2">
              {REPORT_TYPES.map(type => (
                <button
                  key={type.id}
                  onClick={() => setSelectedType(type.id)}
                  className={`px-4 py-2 border border-black rounded-none text-sm font-semibold transition ${
                    selectedType === type.id
                      ? "bg-black text-white"
                      : "bg-white text-black hover:bg-gray-100"
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Reports List */}
      <section className="py-12">
        <div className="container">
          <div className="max-w-6xl mx-auto">
            <div className="max-w-3xl mx-auto text-center py-16">
              <div className="border-2 border-dashed border-gray-300 rounded-none bg-gray-50 p-12">
                <div className="mb-6 flex justify-center">
                  <BarChart3 size={80} className="text-gray-400" />
                </div>
                <h2 className="text-3xl font-bold mb-4">Research Reports Coming Soon</h2>
                <p className="text-lg text-gray-600 mb-6">
                  We're preparing institutional-grade research reports on stablecoin markets, regulatory developments, and cross-border payment trends.
                </p>
                <p className="text-gray-500 mb-8">
                  Our research team is currently developing comprehensive analysis covering market dynamics, regulatory frameworks, and emerging trends in the programmable money ecosystem.
                </p>
                <Link href="/knowledge">
                  <button className="px-6 py-3 bg-black text-white border border-black rounded-none font-semibold hover:bg-gray-800 transition">
                    Browse Knowledge Center
                  </button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

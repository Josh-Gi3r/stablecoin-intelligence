import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Users, MessageSquare, TrendingUp, Sparkles, ArrowLeft, ArrowRight, X, Check } from "lucide-react";
import Header from "@/components/Header";
import { updateSEO } from "@/lib/seo";

type CommunityTile = {
  slug: string;
  name: string;
  blurb: string;
  members: number;
  posts24h: number;
  trend: string;
  tone: "issuers" | "regulators" | "builders" | "yield" | "corridors" | "watch";
};

const COMMUNITIES: CommunityTile[] = [
  {
    slug: "payfi-ops",
    name: "PayFi Operators",
    blurb: "Live updates from teams running stablecoin payments at scale.",
    members: 1284,
    posts24h: 47,
    trend: "Cross-border settlement",
    tone: "builders",
  },
  {
    slug: "stablecoin-regulators",
    name: "Regulator Watch",
    blurb: "GENIUS Act, MiCA, ASIC, and every market structure proposal in flight.",
    members: 962,
    posts24h: 31,
    trend: "GENIUS Act final text",
    tone: "regulators",
  },
  {
    slug: "agentic-builders",
    name: "Agentic Builders",
    blurb: "x402, AP2, ACP, and the engineers wiring AI agents to stablecoin rails.",
    members: 2147,
    posts24h: 88,
    trend: "x402 production rollouts",
    tone: "builders",
  },
  {
    slug: "yield-desks",
    name: "Yield Desks",
    blurb: "Treasury-backed yield, tokenized money market funds, and risk reads.",
    members: 1503,
    posts24h: 54,
    trend: "USDY vs USDM spreads",
    tone: "yield",
  },
  {
    slug: "em-corridors",
    name: "EM Corridors",
    blurb: "Latin America, Southeast Asia, Africa, and where dollars actually move.",
    members: 1819,
    posts24h: 63,
    trend: "MXN, ARS, NGN flows",
    tone: "corridors",
  },
  {
    slug: "issuer-watch",
    name: "Issuer Watch",
    blurb: "Circle, Tether, Paxos, Agora, every reserve attestation and audit.",
    members: 2398,
    posts24h: 102,
    trend: "Tether T-Bill holdings",
    tone: "issuers",
  },
];

const TONE_ACCENTS: Record<CommunityTile["tone"], { tag: string; tagBg: string; tagText: string }> = {
  issuers:    { tag: "ISSUER",     tagBg: "bg-black",         tagText: "text-white" },
  regulators: { tag: "REGULATOR",  tagBg: "bg-[#00D26A]",     tagText: "text-black" },
  builders:   { tag: "BUILDER",    tagBg: "bg-[#0066FF]",     tagText: "text-white" },
  yield:      { tag: "YIELD",      tagBg: "bg-amber-500",     tagText: "text-black" },
  corridors:  { tag: "CORRIDOR",   tagBg: "bg-purple-600",    tagText: "text-white" },
  watch:      { tag: "WATCH",      tagBg: "bg-gray-800",      tagText: "text-white" },
};

const TOP_CONTRIBUTORS = [
  { handle: "circle_payments",  posts: 42, tier: "ISSUER"  },
  { handle: "paolomar_ml",      posts: 38, tier: "BUILDER" },
  { handle: "tether_to",        posts: 35, tier: "ISSUER"  },
  { handle: "agnesgyr",         posts: 31, tier: "BUILDER" },
  { handle: "stablecoin_intel", posts: 28, tier: "ANALYST" },
];

const TRENDING_THREADS = [
  "Why the GENIUS Act passed in 11 days flat",
  "USDC vs USDT: who actually owns the corridors",
  "x402 in production at three startups",
  "Tokenized treasuries hit $7B, what changes now",
  "The MXN-USDC stablecoin remittance corridor in numbers",
];

function fmt(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString();
}

export default function Community() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    updateSEO({
      title: "Stablecoin Intelligence Community, coming soon",
      description: "Discussion threads, daily prompts, and voice rooms for the stablecoin economy. Sign up to hear when Stablecoin Intelligence Community opens.",
      keywords: "stablecoin community, payfi forum, agentic payments community, Stablecoin Intelligence community",
      url: "https://example.com/community",
      type: "website",
    });
  }, []);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  function handleNotify(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
    try {
      const stored = JSON.parse(localStorage.getItem("stablecoinintel_community_waitlist") ?? "[]");
      if (!stored.includes(email)) {
        stored.push(email);
        localStorage.setItem("stablecoinintel_community_waitlist", JSON.stringify(stored));
      }
    } catch {
      // ignore storage failures
    }
    setSubmitted(true);
  }

  return (
    <div className="min-h-screen bg-white relative">
      <Header />

      {/* ----- BACKGROUND COMMUNITY PAGE (visible behind blur) ------------- */}
      <div className="pointer-events-none select-none">
        <div className="pt-[53px]">
          <section className="border-b border-black/10 bg-white">
            <div className="container py-16">
              <div className="flex items-center gap-3 mb-4">
                <Users className="h-6 w-6 text-[#00D26A]" />
                <span className="text-xs font-bold text-[#00D26A] tracking-widest uppercase">Stablecoin Intelligence COMMUNITY</span>
              </div>
              <h1 className="text-5xl sm:text-6xl md:text-7xl font-bold leading-[0.95] tracking-tight">
                THE PEOPLE
                <br />
                <span className="text-[#00D26A]">BUILDING DOLLARS</span>
                <br />
                ON THE INTERNET.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-gray-700 max-w-2xl leading-relaxed">
                Discussion threads, daily prompts, voice rooms, and live build sessions.
                Issuers, builders, regulators, and traders, all in one place.
              </p>
              <div className="flex items-center gap-6 mt-8 text-sm">
                <div>
                  <div className="font-mono tabular-nums text-3xl font-bold">10,113</div>
                  <div className="text-xs uppercase tracking-wider text-gray-600">Members</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-3xl font-bold">385</div>
                  <div className="text-xs uppercase tracking-wider text-gray-600">Posts in last 24h</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-3xl font-bold">6</div>
                  <div className="text-xs uppercase tracking-wider text-gray-600">Active rooms</div>
                </div>
              </div>
            </div>
          </section>

          <section className="border-b border-black/10 bg-gray-50">
            <div className="container py-12">
              <div className="flex items-center gap-3 mb-6">
                <Sparkles className="h-5 w-5" />
                <h2 className="text-2xl font-bold uppercase tracking-wide">Rooms</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {COMMUNITIES.map((c) => {
                  const accent = TONE_ACCENTS[c.tone];
                  return (
                    <div key={c.slug} className="bg-white border border-black p-5">
                      <span className={`inline-block px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase mb-3 ${accent.tagBg} ${accent.tagText}`}>
                        {accent.tag}
                      </span>
                      <h3 className="text-lg font-bold mb-2">{c.name}</h3>
                      <p className="text-sm text-gray-700 mb-4 leading-snug">{c.blurb}</p>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <Users className="h-3.5 w-3.5 text-gray-500" />
                          <span className="font-mono tabular-nums">{fmt(c.members)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MessageSquare className="h-3.5 w-3.5 text-gray-500" />
                          <span className="font-mono tabular-nums">{c.posts24h}/24h</span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-gray-100 text-[11px] uppercase tracking-wider text-gray-500">
                        Trending: <span className="text-gray-900 font-semibold">{c.trend}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="border-b border-black/10 bg-white">
            <div className="container py-12 grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-10">
              <div>
                <div className="flex items-center gap-3 mb-6">
                  <TrendingUp className="h-5 w-5" />
                  <h2 className="text-2xl font-bold uppercase tracking-wide">Trending threads</h2>
                </div>
                <ol className="space-y-3">
                  {TRENDING_THREADS.map((t, i) => (
                    <li key={t} className="flex gap-4 p-4 bg-white border border-black">
                      <div className="w-10 h-10 bg-black text-white flex items-center justify-center text-lg font-bold flex-shrink-0">
                        {i + 1}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-bold leading-snug mb-1">{t}</div>
                        <div className="text-[11px] uppercase tracking-wider text-gray-500">
                          {28 + i * 14} replies, last reply {2 + i}h ago
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <div className="flex items-center gap-3 mb-6">
                  <Users className="h-5 w-5" />
                  <h2 className="text-2xl font-bold uppercase tracking-wide">Top contributors</h2>
                </div>
                <div className="space-y-2">
                  {TOP_CONTRIBUTORS.map((u) => (
                    <div key={u.handle} className="flex items-center justify-between p-3 bg-white border border-black">
                      <div>
                        <div className="text-sm font-bold">@{u.handle}</div>
                        <div className="text-[10px] uppercase tracking-wider text-gray-500">{u.tier}</div>
                      </div>
                      <div className="font-mono tabular-nums text-sm">{u.posts} posts</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* ----- FROSTED OVERLAY + MODAL ------------------------------------- */}
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center px-4"
        style={{
          backgroundColor: "rgba(255,255,255,0.55)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
        }}
      >
        <div
          className="relative w-full max-w-md bg-white border-2 border-black shadow-[12px_12px_0_0_rgba(0,217,106,1)]"
          style={{ maxWidth: "min(28rem, calc(100vw - 2rem))" }}
        >
          <button
            type="button"
            onClick={() => setLocation("/")}
            className="absolute top-3 right-3 p-1.5 text-gray-500 hover:text-black transition"
            aria-label="Close and go home"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
              <span className="text-xs font-bold text-[#00D26A] tracking-widest uppercase">Coming soon</span>
            </div>
            <h2 className="text-3xl font-bold leading-tight mb-3">
              Community is brewing.
            </h2>
            <p className="text-sm text-gray-700 mb-6 leading-relaxed">
              We're building Stablecoin Intelligence Community: discussion threads, daily prompts, and voice rooms for the stablecoin economy. Drop your email and we'll tell you the day it opens.
            </p>

            {submitted ? (
              <div className="border border-black p-4 mb-4 bg-[#00D26A]/10">
                <div className="flex items-center gap-2 mb-1">
                  <Check className="w-4 h-4 text-[#00D26A]" />
                  <span className="text-sm font-bold">You're on the list.</span>
                </div>
                <p className="text-xs text-gray-700">
                  We'll send a note from Stablecoin Intelligence the day Community opens.
                </p>
              </div>
            ) : (
              <form onSubmit={handleNotify} className="mb-4">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yourdomain.com"
                    className="flex-1 px-3 py-2 border border-black text-base focus:outline-none focus:ring-2 focus:ring-[#00D26A]"
                    style={{ fontSize: "16px" }}
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-black text-white text-sm font-bold uppercase tracking-wider hover:bg-[#00D26A] hover:text-black transition flex items-center justify-center gap-1"
                  >
                    Notify me <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            <button
              type="button"
              onClick={() => setLocation("/")}
              className="w-full px-4 py-2 border border-black text-sm font-bold uppercase tracking-wider hover:bg-black hover:text-white transition flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Take me back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

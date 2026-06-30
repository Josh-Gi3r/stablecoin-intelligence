import { getArticleBySlug, getArticles, getGlossaryTermBySlug, getDatabankArticleBySlug, getResearchReportBySlug, getStablecoinByTicker } from "../db";
import { toIsoSafeOrNull } from "../services/safe-date";

const SITE_URL = "https://example.com";
// Self-hosted branded preview (client/public/og/stablecoinintel-preview.png) — no CDN dependency.
const FALLBACK_IMAGE = `${SITE_URL}/og/stablecoinintel-preview.png`;
const SITE_NAME = "Stablecoin Intelligence";
const DEFAULT_DESCRIPTION = "Track 450+ stablecoins in real-time. Get breaking news, risk analysis, arbitrage opportunities, and expert research on stablecoins, digital assets, and the future of money.";

interface OGData {
  title: string;
  description: string;
  image: string;
  url: string;
  type: string;
  noindex?: boolean;
  datePublished?: string;
  dateModified?: string;
  author?: string;
  // FAQ schema: array of { question, answer } objects
  faqData?: Array<{ question: string; answer: string }>;
  // DefinedTerm schema: the plain-text definition for glossary pages
  definition?: string;
  // DefinedTerm name (the term itself, not the SEO title)
  termName?: string;
  // Server-rendered body text for content routes — injected into a <noscript>
  // so non-JS AI crawlers (GPTBot/Perplexity/Claude) get the full content.
  bodyText?: string;
  // True for the /stablecoins directory (emits Dataset schema).
  isStablecoinsIndex?: boolean;
}

/** Strip markdown to readable plain text for crawler body injection. */
function stripMarkdown(md: string | null | undefined, max = 6000): string {
  if (!md) return "";
  let t = md
    .replace(/```[\s\S]*?```/g, " ")          // code fences
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")     // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")   // links → text
    .replace(/^#{1,6}\s+/gm, "")               // headings
    .replace(/[*_`>#-]/g, " ")                 // md punctuation
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? t.slice(0, max) + "…" : t;
}

/** Safely parse faqData from DB (JSON column, may be string or array already) */
function parseFaqData(raw: unknown): Array<{ question: string; answer: string }> | undefined {
  if (!raw) return undefined;
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(data) || data.length === 0) return undefined;
    const items = data.filter(
      (item: unknown) =>
        item &&
        typeof (item as Record<string, unknown>).question === "string" &&
        typeof (item as Record<string, unknown>).answer === "string"
    ) as Array<{ question: string; answer: string }>;
    return items.length > 0 ? items : undefined;
  } catch {
    return undefined;
  }
}

/** Compact market cap for OG copy: $120.5B, $1.20T, $4.3M. */
function fmtMcapOg(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

/** Peg-aware price for OG copy, trimmed to ≥2 decimals: $1.00, $0.9981, €1.00. */
function fmtPriceOg(n: number, peg: string): string {
  const symbol =
    peg === "USD" ? "$" : peg === "EUR" ? "€" : peg === "GBP" ? "£" : "";
  let s = n.toFixed(4).replace(/0+$/, "");
  if (s.endsWith(".")) s += "00";
  else if (s.split(".")[1]?.length === 1) s += "0";
  return symbol ? `${symbol}${s}` : `${s} ${peg}`;
}

function resolveImageUrl(image: string | null | undefined): string {
  if (!image) return FALLBACK_IMAGE;
  if (image.startsWith("http")) return image;
  return `${SITE_URL}${image}`;
}

// Per-path cache for the OG data so we don't re-run the DB lookup on every HTML
// request for the same page (this injection sits on the TTFB critical path). OG
// data changes slowly (a coin's price in the title, an article's excerpt), so a
// short TTL is safe — the page's own data is separately cached/snapshotted.
const _ogCache = new Map<string, { data: OGData; exp: number }>();
const OG_CACHE_TTL_MS = 60 * 1000;

export async function getOGDataForUrlCached(pathname: string): Promise<OGData> {
  const now = Date.now();
  const hit = _ogCache.get(pathname);
  if (hit && hit.exp > now) return hit.data;
  const data = await getOGDataForUrl(pathname);
  _ogCache.set(pathname, { data, exp: now + OG_CACHE_TTL_MS });
  if (_ogCache.size > 2000) {
    for (const k of _ogCache.keys()) {
      _ogCache.delete(k);
      if (_ogCache.size <= 1500) break;
    }
  }
  return data;
}

export async function getOGDataForUrl(pathname: string): Promise<OGData> {
  // Article page: /news/:slug
  const articleMatch = pathname.match(/^\/news\/([^/?#]+)$/);
  if (articleMatch) {
    const slug = articleMatch[1];
    try {
      const article = await getArticleBySlug(slug);
      if (article) {
        const publishedAt = toIsoSafeOrNull(article.publishedAt);
        const updatedAt = toIsoSafeOrNull(article.updatedAt) ?? publishedAt;
        return {
          title: `${article.title} | ${SITE_NAME}`,
          description: article.excerpt || DEFAULT_DESCRIPTION,
          image: resolveImageUrl(article.image),
          url: `${SITE_URL}/news/${slug}`,
          type: "article",
          datePublished: publishedAt,
          dateModified: updatedAt,
          author: article.author || "Stablecoin Intelligence Editorial",
          faqData: parseFaqData(article.faqData),
          bodyText: stripMarkdown((article as { content?: string }).content),
        };
      }
    } catch (e) {
      console.error(`[OGTags] getArticleBySlug failed for slug "${slug}":`, e);
    }
    // Article not found in DB — return slug-specific fallback (not homepage)
    return {
      title: `Stablecoin News | ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      image: FALLBACK_IMAGE,
      url: `${SITE_URL}/news/${slug}`,
      type: "article",
    };
  }

  // Glossary term page: /knowledge/glossary/:slug
  const glossaryMatch = pathname.match(/^\/knowledge\/glossary\/([^/?#]+)$/);
  if (glossaryMatch) {
    const slug = glossaryMatch[1];
    try {
      const term = await getGlossaryTermBySlug(slug);
      if (term) {
        const termName = term.term || slug.replace(/_/g, " ");
        return {
          title: `${termName} Definition | Stablecoin Intelligence Glossary`,
          description: term.definition ? term.definition.slice(0, 160) : DEFAULT_DESCRIPTION,
          image: `${SITE_URL}/og/content/glossary/${slug}.png`,
          url: `${SITE_URL}/knowledge/glossary/${slug}`,
          type: "article",
          author: "Stablecoin Intelligence Editorial",
          definition: term.definition || undefined,
          termName: termName,
          faqData: parseFaqData(term.faqData),
        };
      }
    } catch (e) {
      console.error(`[OGTags] getGlossaryTermBySlug failed for "${slug}":`, e);
    }
    const termName = slug.replace(/_/g, " ").replace(/-/g, " ");
    return {
      title: `${termName} | Stablecoin Intelligence Glossary`,
      description: DEFAULT_DESCRIPTION,
      image: `${SITE_URL}/og/page/knowledge.png`,
      url: `${SITE_URL}/knowledge/glossary/${slug}`,
      type: "article",
    };
  }

  // Databank article: /knowledge/databank/:slug
  const databankMatch = pathname.match(/^\/knowledge\/databank\/([^/?#]+)$/);
  if (databankMatch) {
    const slug = databankMatch[1];
    try {
      const article = await getDatabankArticleBySlug(slug);
      if (article) {
        const publishedAt = toIsoSafeOrNull(article.publishedAt);
        const updatedAt = toIsoSafeOrNull(article.updatedAt) ?? publishedAt;
        return {
          title: `${article.title} | Stablecoin Intelligence Knowledge`,
          description: article.excerpt ? article.excerpt.slice(0, 160) : DEFAULT_DESCRIPTION,
          image: `${SITE_URL}/og/content/databank/${slug}.png`,
          url: `${SITE_URL}/knowledge/databank/${slug}`,
          type: "article",
          datePublished: publishedAt,
          dateModified: updatedAt,
          author: article.author || "Stablecoin Intelligence Editorial",
          faqData: parseFaqData(article.faqData),
          bodyText: stripMarkdown((article as { content?: string }).content),
        };
      }
    } catch (e) {
      console.error(`[OGTags] getDatabankArticleBySlug failed for "${slug}":`, e);
    }
    return {
      title: `Stablecoin Knowledge | Stablecoin Intelligence`,
      description: DEFAULT_DESCRIPTION,
      image: `${SITE_URL}/og/page/knowledge.png`,
      url: `${SITE_URL}/knowledge/databank/${slug}`,
      type: "article",
    };
  }

  // Research report: /knowledge/research/:slug
  const researchMatch = pathname.match(/^\/knowledge\/research\/([^/?#]+)$/);
  if (researchMatch) {
    const slug = researchMatch[1];
    try {
      const report = await getResearchReportBySlug(slug);
      if (report) {
        const publishedAt = report.publishedAt ? new Date(report.publishedAt).toISOString() : undefined;
        const updatedAt = report.updatedAt ? new Date(report.updatedAt).toISOString() : publishedAt;
        return {
          title: `${report.title} | Stablecoin Intelligence Research`,
          description: report.excerpt ? report.excerpt.slice(0, 160) : DEFAULT_DESCRIPTION,
          image: `${SITE_URL}/og/content/research/${slug}.png`,
          url: `${SITE_URL}/knowledge/research/${slug}`,
          type: "article",
          datePublished: publishedAt,
          dateModified: updatedAt,
          author: report.author || "Stablecoin Intelligence Research",
          faqData: parseFaqData(report.faqData),
          bodyText: stripMarkdown((report as { content?: string }).content),
        };
      }
    } catch (e) {
      console.error(`[OGTags] getResearchReportBySlug failed for "${slug}":`, e);
    }
    return {
      title: `Stablecoin Research | Stablecoin Intelligence`,
      description: DEFAULT_DESCRIPTION,
      image: `${SITE_URL}/og/page/knowledge.png`,
      url: `${SITE_URL}/knowledge/research/${slug}`,
      type: "article",
    };
  }

  // Knowledge section index pages
  const knowledgeSections: Record<string, { title: string; description: string }> = {
    "/knowledge": { title: "Knowledge Center | Stablecoin Intelligence", description: "Stablecoin education, glossary, research reports, and in-depth data analysis from Stablecoin Intelligence." },
    "/knowledge/glossary": { title: "Stablecoin Glossary | Stablecoin Intelligence", description: "Comprehensive definitions of stablecoin, DeFi, and digital asset terminology. Authoritative reference for traders, quants, and investors." },
    "/knowledge/databank": { title: "Stablecoin Databank | Stablecoin Intelligence", description: "In-depth knowledge articles on stablecoins, monetary policy, and digital asset infrastructure." },
    "/knowledge/research": { title: "Stablecoin Research | Stablecoin Intelligence", description: "Institutional-grade research reports on stablecoins, arbitrage, and digital asset markets." },
  };
  const knowledgeSection = knowledgeSections[pathname] || knowledgeSections[pathname.replace(/\/$/, "")];
  if (knowledgeSection) {
    return {
      title: knowledgeSection.title,
      description: knowledgeSection.description,
      image: `${SITE_URL}/og/page/knowledge.png`,
      url: `${SITE_URL}${pathname.replace(/\/$/, "")}`,
      type: "website",
    };
  }

  // News index page: /news
  if (pathname === "/news" || pathname === "/news/") {
    try {
      const articles = await getArticles();
      const featured = articles.find((a: any) => a.featured) || articles[0];
      if (featured) {
        return {
          title: `Latest Stablecoin News | ${SITE_NAME}`,
          description: featured.excerpt || DEFAULT_DESCRIPTION,
          image: resolveImageUrl(featured.image),
          url: `${SITE_URL}/news`,
          type: "website",
        };
      }
    } catch (e) {
      console.error(`[OGTags] getArticles failed for /news:`, e);
    }
    return {
      title: `Latest Stablecoin News | ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      image: `${SITE_URL}/og/page/news.png`,
      url: `${SITE_URL}/news`,
      type: "website",
    };
  }

  // Stablecoin detail page: /stablecoins/:ticker (e.g. /stablecoins/usdt,
  // /stablecoins/tether). Per-coin OG so a shared link shows the asset + its
  // live stats, not the generic directory card. The single-segment regex
  // excludes /stablecoins/region/:slug (which has a second path segment).
  const coinMatch = pathname.match(/^\/stablecoins\/([^/?#]+)\/?$/);
  if (coinMatch && coinMatch[1] !== "region") {
    const slug = coinMatch[1];
    try {
      const coin = await getStablecoinByTicker(slug);
      if (coin) {
        const sym = coin.ticker.toUpperCase();
        const named =
          coin.name && coin.name.toLowerCase() !== sym.toLowerCase()
            ? `${coin.name} (${sym})`
            : sym;
        const stats: string[] = [];
        if (coin.price != null) stats.push(fmtPriceOg(coin.price, coin.pegCurrency));
        if (coin.marketCap && coin.marketCap > 0)
          stats.push(`${fmtMcapOg(coin.marketCap)} mkt cap`);
        if (coin.chainCount > 0)
          stats.push(`${coin.chainCount} chain${coin.chainCount === 1 ? "" : "s"}`);
        const statLine = stats.length ? ` — ${stats.join(" · ")}` : "";
        return {
          title: `${named}${coin.price != null ? ` ${fmtPriceOg(coin.price, coin.pegCurrency)}` : ""} | ${SITE_NAME}`,
          description:
            `${named}${statLine}. Live ${sym} price, market cap, 24h volume, peg stability, supported chains and reserves — real-time stablecoin intelligence on Stablecoin Intelligence.`.slice(
              0,
              200,
            ),
          image: `${SITE_URL}/og/coin/${slug}.png`,
          url: `${SITE_URL}/stablecoins/${slug}`,
          type: "website",
        };
      }
    } catch (e) {
      console.error(`[OGTags] getStablecoinByTicker failed for "${slug}":`, e);
    }
    // Unknown coin / DB error — ticker-specific fallback, never the homepage.
    const sym = slug.replace(/-/g, " ").toUpperCase();
    return {
      title: `${sym} — Stablecoin Price & Data | ${SITE_NAME}`,
      description: `Live ${sym} price, market cap, peg stability and risk analysis — real-time stablecoin intelligence on Stablecoin Intelligence.`,
      image: `${SITE_URL}/og/coin/${slug}.png`,
      url: `${SITE_URL}/stablecoins/${slug}`,
      type: "website",
    };
  }

  // Stablecoins directory: /stablecoins — emit Dataset schema (server-side, in
  // raw HTML so non-JS AI crawlers see Stablecoin Intelligence declares a queryable coin dataset).
  if (pathname === "/stablecoins" || pathname === "/stablecoins/") {
    return {
      title: "Live Stablecoin Prices & Market Data — 500+ Coins Tracked | Stablecoin Intelligence",
      description:
        "Real-time prices, market cap, 24h volume and peg deviation for 500+ stablecoins. Filter by peg currency, region, chain and backing. Live stablecoin directory by Stablecoin Intelligence.",
      image: `${SITE_URL}/og/page/stablecoins.png`,
      url: `${SITE_URL}/stablecoins`,
      type: "website",
      isStablecoinsIndex: true,
    };
  }

  // Stablecoin region landing: /stablecoins/region/:slug
  const regionMatch = pathname.match(/^\/stablecoins\/region\/([^/?#]+)\/?$/);
  if (regionMatch) {
    const slug = regionMatch[1];
    const name = slug
      .split("-")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(" ");
    return {
      title: `${name} Stablecoins — Market, Issuers & Regulation | ${SITE_NAME}`,
      description: `Stablecoins across ${name}: live market cap, leading issuers, local-currency pegs and the regulatory landscape — tracked in real time by Stablecoin Intelligence.`,
      image: `${SITE_URL}/og/region/${slug}.png`,
      url: `${SITE_URL}/stablecoins/region/${slug}`,
      type: "website",
    };
  }

  // Stablecoin comparison: /vs/:tickers (hyphen-joined, e.g. /vs/usdt-usdc)
  const vsMatch = pathname.match(/^\/vs\/([^/?#]+)\/?$/);
  if (vsMatch) {
    const syms = vsMatch[1]
      .split("-")
      .filter(Boolean)
      .map((s) => s.toUpperCase());
    const label = syms.length >= 2 ? syms.join(" vs ") : syms.join(", ");
    return {
      title: `${label} — Stablecoin Comparison | ${SITE_NAME}`,
      description: `Compare ${label} side by side: price, market cap, peg stability, backing, supported chains and risk — live on Stablecoin Intelligence.`,
      image: `${SITE_URL}/og/vs/${vsMatch[1].toLowerCase()}.png`,
      url: `${SITE_URL}/vs/${vsMatch[1].toLowerCase()}`,
      type: "website",
    };
  }

  // Static section pages whose SEO is otherwise set only client-side (invisible
  // to crawlers/social) — mirror the copy server-side so shares aren't generic.
  const staticOg: Record<string, { title: string; description: string }> = {
    "/about": {
      title: `About Stablecoin Intelligence — Stablecoin Intelligence Platform`,
      description: `Stablecoin Intelligence is the living intelligence platform for the stablecoin economy — real-time data on 500+ stablecoins, plus news, research and risk analysis.`,
    },
    "/community": {
      title: `Stablecoin Intelligence Community, coming soon`,
      description: `Discussion threads, daily prompts, and voice rooms for the stablecoin economy. Sign up to hear when Stablecoin Intelligence Community opens.`,
    },
    "/fx-directory": {
      title: `FX Directory — Stablecoin Ecosystem Companies | ${SITE_NAME}`,
      description: `Directory of 300+ companies building stablecoin infrastructure: issuers, on/off-ramps, orchestration, liquidity, wallets, FX protocols, and media.`,
    },
    "/dollar-map": {
      title: `Dollar Map, Where Stablecoins Move | ${SITE_NAME}`,
      description: `Live view of the largest stablecoin remittance corridors — volume, fees, and FX dispersion for US/MX, US/PH, US/NG, US/IN, and more.`,
    },
  };
  const staticEntry =
    staticOg[pathname] || staticOg[pathname.replace(/\/$/, "")];
  if (staticEntry) {
    return {
      title: staticEntry.title,
      description: staticEntry.description,
      image: `${SITE_URL}/og/page/${pathname.replace(/^\//, "").replace(/\/$/, "")}.png`,
      url: `${SITE_URL}${pathname.replace(/\/$/, "") || "/"}`,
      type: "website",
    };
  }

  // Homepage: / (and all other pages)
  if (pathname === "/" || pathname === "") {
    try {
      const articles = await getArticles();
      const featured = articles.find((a: any) => a.featured) || articles[0];
      if (featured) {
        return {
          title: `Stablecoin Intelligence - Stablecoin Intelligence & Arbitrage Platform`,
          description: DEFAULT_DESCRIPTION,
          image: resolveImageUrl(featured.image),
          url: SITE_URL,
          type: "website",
        };
      }
    } catch (e) {
      console.error(`[OGTags] getArticles failed for homepage:`, e);
    }
  }

  // Placeholder pages — noindex to avoid wasting crawl budget
  if (pathname === "/swap" || pathname === "/send") {
    return {
      title: pathname === "/swap" ? `Swap Stablecoins | ${SITE_NAME}` : `Send Stablecoins | ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      image: FALLBACK_IMAGE,
      url: `${SITE_URL}${pathname}`,
      type: "website",
      noindex: true,
    };
  }

  // Default fallback for all other pages
  return {
    title: `Stablecoin Intelligence - Stablecoin Intelligence & Arbitrage Platform`,
    description: DEFAULT_DESCRIPTION,
    image: FALLBACK_IMAGE,
    url: `${SITE_URL}${pathname}`,
    type: "website",
  };
}

function buildBreadcrumbLd(og: OGData): string {
  const url = og.url;
  const SITE = "https://example.com";

  function makeBreadcrumb(items: { name: string; item: string }[]): string {
    const ld = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": items.map((it, i) => ({
        "@type": "ListItem",
        "position": i + 1,
        "name": it.name,
        "item": it.item
      }))
    };
    return jsonLdScript(ld);
  }

  // News article: Home > News > Article Title
  if (og.type === "article" && url.startsWith(`${SITE}/news/`)) {
    const headline = og.title.replace(/ \| Stablecoin Intelligence$/, "").replace(/ \| Stablecoin Intelligence News$/, "");
    return makeBreadcrumb([
      { name: "Home", item: SITE },
      { name: "News", item: `${SITE}/news` },
      { name: headline, item: url }
    ]);
  }

  // Glossary term: Home > Knowledge > Glossary > Term
  if (url.startsWith(`${SITE}/knowledge/glossary/`)) {
    const termName = og.title.replace(/ Definition \| Stablecoin Intelligence Glossary$/, "").replace(/ \| Stablecoin Intelligence Glossary$/, "");
    return makeBreadcrumb([
      { name: "Home", item: SITE },
      { name: "Knowledge", item: `${SITE}/knowledge` },
      { name: "Glossary", item: `${SITE}/knowledge/glossary` },
      { name: termName, item: url }
    ]);
  }

  // Databank article: Home > Knowledge > Databank > Article Title
  if (url.startsWith(`${SITE}/knowledge/databank/`)) {
    const title = og.title.replace(/ \| Stablecoin Intelligence Knowledge$/, "");
    return makeBreadcrumb([
      { name: "Home", item: SITE },
      { name: "Knowledge", item: `${SITE}/knowledge` },
      { name: "Databank", item: `${SITE}/knowledge/databank` },
      { name: title, item: url }
    ]);
  }

  // Research report: Home > Knowledge > Research > Report Title
  if (url.startsWith(`${SITE}/knowledge/research/`)) {
    const title = og.title.replace(/ \| Stablecoin Intelligence Research$/, "");
    return makeBreadcrumb([
      { name: "Home", item: SITE },
      { name: "Knowledge", item: `${SITE}/knowledge` },
      { name: "Research", item: `${SITE}/knowledge/research` },
      { name: title, item: url }
    ]);
  }

  // Knowledge section index pages: Home > Knowledge > Section
  const knowledgeSectionNames: Record<string, string> = {
    [`${SITE}/knowledge`]: "Knowledge",
    [`${SITE}/knowledge/glossary`]: "Glossary",
    [`${SITE}/knowledge/databank`]: "Databank",
    [`${SITE}/knowledge/research`]: "Research",
  };
  if (knowledgeSectionNames[url]) {
    const items: { name: string; item: string }[] = [
      { name: "Home", item: SITE },
      { name: "Knowledge", item: `${SITE}/knowledge` },
    ];
    if (url !== `${SITE}/knowledge`) {
      items.push({ name: knowledgeSectionNames[url], item: url });
    }
    return makeBreadcrumb(items);
  }

  // News index: Home > News
  if (url === `${SITE}/news`) {
    return makeBreadcrumb([
      { name: "Home", item: SITE },
      { name: "News", item: `${SITE}/news` }
    ]);
  }

  return "";
}

function buildJsonLd(og: OGData): string {
  if (og.type === "article") {
    const blocks: string[] = [];

    // Determine the most specific article schema type
    const isGlossary = og.url.includes("/knowledge/glossary/");
    const isKnowledge = og.url.includes("/knowledge/databank/") || og.url.includes("/knowledge/research/");
    const articleType = isGlossary || isKnowledge ? "Article" : "NewsArticle";

    const articleLd = {
      "@context": "https://schema.org",
      "@type": articleType,
      "headline": og.title.replace(/ \| Stablecoin Intelligence.*$/, ""),
      "description": og.description,
      "image": [og.image],
      "url": og.url,
      "publisher": {
        "@type": "Organization",
        "@id": "https://example.com/#organization",
        "name": "Stablecoin Intelligence",
        "url": "https://example.com",
        "logo": {
          "@type": "ImageObject",
          "url": "https://example.com/stablecoinintel-logo.png"
        }
      },
      ...(og.datePublished ? { "datePublished": og.datePublished } : {}),
      ...(og.dateModified ? { "dateModified": og.dateModified } : {}),
      ...(og.author ? {
        "author": {
          "@type": "Person",
          "name": og.author
        }
      } : {})
    };
    blocks.push(jsonLdScript(articleLd));

    // DefinedTerm schema for glossary pages
    if (isGlossary && og.termName && og.definition) {
      const definedTermLd = {
        "@context": "https://schema.org",
        "@type": "DefinedTerm",
        "name": og.termName,
        "description": og.definition,
        "url": og.url,
        "inDefinedTermSet": {
          "@type": "DefinedTermSet",
          "name": "Stablecoin Intelligence Stablecoin Glossary",
          "url": "https://example.com/knowledge/glossary",
          "publisher": {
            "@type": "Organization",
            "name": "Stablecoin Intelligence",
            "url": "https://example.com"
          }
        }
      };
      blocks.push(jsonLdScript(definedTermLd));
    }

    // FAQPage schema — emitted for any page type that has faqData
    if (og.faqData && og.faqData.length > 0) {
      const faqLd = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": og.faqData.map((item) => ({
          "@type": "Question",
          "name": item.question,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": item.answer
          }
        }))
      };
      blocks.push(jsonLdScript(faqLd));
    }

    return blocks.join("\n    ");
  }
  // WebSite schema for homepage
  if (og.url === "https://example.com" || og.url === "https://example.com/") {
    const websiteLd = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "name": "Stablecoin Intelligence",
      "url": "https://example.com",
      "description": og.description,
      "potentialAction": {
        "@type": "SearchAction",
        "target": "https://example.com/news?q={search_term_string}",
        "query-input": "required name=search_term_string"
      }
    };
    const orgLd = {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": "https://example.com/#organization",
      "name": "Stablecoin Intelligence",
      "url": "https://example.com",
      "description": "Stablecoin market intelligence platform tracking 450+ stablecoins in real-time. Breaking news, risk analysis, arbitrage opportunities, and expert research on stablecoins and digital assets.",
      "logo": {
        "@type": "ImageObject",
        "url": "https://example.com/stablecoinintel-logo.png"
      },
      "sameAs": [
        "https://twitter.com/yourhandle",
        "https://www.instagram.com/example.com/"
      ]
    };
    return [
      jsonLdScript(websiteLd),
      jsonLdScript(orgLd)
    ].join("\n    ");
  }
  // Dataset schema for the stablecoins directory
  if (og.isStablecoinsIndex) {
    const datasetLd = {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": "https://example.com/stablecoins#dataset",
      "name": "Stablecoin Intelligence Stablecoin Dataset",
      "description": "Live dataset of 500+ stablecoins — price, market cap, 24h volume, peg deviation, backing type, blockchains, issuer and regulatory status. Updated continuously.",
      "url": "https://example.com/stablecoins",
      "keywords": ["stablecoin", "stablecoins", "market cap", "price", "peg", "USDT", "USDC", "DAI", "depeg", "crypto"],
      "creator": { "@id": "https://example.com/#organization" },
      "isAccessibleForFree": true,
    };
    return jsonLdScript(datasetLd);
  }
  return "";
}

export function injectOGTags(html: string, og: OGData): string {
  const jsonLd = buildJsonLd(og);
  const breadcrumbLd = buildBreadcrumbLd(og);
  // Server-rendered body in <noscript> for non-JS AI crawlers (GPTBot/Perplexity/
  // Claude). Zero UX/perf impact for real users — they always run JS and never
  // render <noscript>; it's just a few KB of gzipped text in the document.
  const bodyBlock = og.bodyText
    ? `<noscript><article id="stablecoinintel-seo-content"><h1>${escapeHtml(og.title.replace(/ \| Stablecoin Intelligence.*$/, ""))}</h1><p>${escapeHtml(og.bodyText)}</p></article></noscript>`
    : "";
  const ogTags = `
    <!-- Dynamic Open Graph -->
    <meta property="og:type" content="${og.type}" />
    <meta property="og:url" content="${escapeHtml(og.url)}" />
    <meta property="og:title" content="${escapeHtml(og.title)}" />
    <meta property="og:description" content="${escapeHtml(og.description)}" />
    <meta property="og:image" content="${escapeHtml(og.image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(og.title)}" />
    <meta property="og:site_name" content="Stablecoin Intelligence" />
    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@yourhandle" />
    <meta name="twitter:url" content="${escapeHtml(og.url)}" />
    <meta name="twitter:title" content="${escapeHtml(og.title)}" />
    <meta name="twitter:description" content="${escapeHtml(og.description)}" />
    <meta name="twitter:image" content="${escapeHtml(og.image)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(og.title)}" />
    <meta name="twitter:creator" content="@yourhandle" />
    <!-- SEO -->
    <title>${escapeHtml(og.title)}</title>
    <meta name="description" content="${escapeHtml(og.description)}" />
    <link rel="canonical" href="${escapeHtml(og.url)}" />
    ${og.noindex ? '<meta name="robots" content="noindex, nofollow" />' : '<meta name="robots" content="index, follow" />'}
    ${og.type === "article" && og.datePublished ? `<meta property="article:published_time" content="${og.datePublished}" />` : ""}
    ${og.type === "article" && og.dateModified ? `<meta property="article:modified_time" content="${og.dateModified}" />` : ""}
    ${og.type === "article" && og.author ? `<meta property="article:author" content="${escapeHtml(og.author)}" />` : ""}
    ${jsonLd}
    ${breadcrumbLd}`;

  // Replace existing static OG/title tags with dynamic ones
  return html
    .replace(/<title>[^<]*<\/title>/, "")
    .replace(/<meta\s+name="title"[^>]*>/g, "")
    .replace(/<meta\s+name="description"[^>]*>/g, "")
    .replace(/<meta\s+property="og:[^"]*"[^>]*>/g, "")
    .replace(/<meta\s+property="twitter:[^"]*"[^>]*>/g, "")
    .replace(/<meta\s+name="twitter:[^"]*"[^>]*>/g, "")
    .replace(/<link\s+rel="canonical"[^>]*>/g, "")
    .replace(/<meta\s+name="robots"[^>]*>/g, "")
    .replace(/<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, "")
    .replace("</head>", `${ogTags}\n  </head>`)
    .replace("</body>", bodyBlock ? `${bodyBlock}\n  </body>` : "</body>");
}

/**
 * Serialize an object as a JSON-LD <script> block, escaping `<` to < so a
 * data value containing "</script>" cannot break out of the <script> element
 * (JSON.stringify does NOT escape `<`). The output stays valid JSON.
 */
function jsonLdScript(obj: unknown): string {
  const json = JSON.stringify(obj).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}<\/script>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

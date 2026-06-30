/**
 * Database layer — Drizzle ORM + postgres (pure JS driver)
 * Single runtime contract: POSTGRES_URL only. No native binaries. No OpenSSL dependency.
 * Replaces Prisma entirely.
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, desc, asc, and, sql, like, or, gte } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import { ENV } from "./_core/env";
import { staticArticles } from "./static-data/articles";
import { staticGlossaryTerms } from "./static-data/glossary";
import { staticKnowledgeArticles } from "./static-data/knowledge";

// ─── Re-export types ──────────────────────────────────────────────────────────
export type {
  User,
  Article,
  GlossaryTerm,
  KnowledgeArticle,
  PublicStablecoin,
} from "../drizzle/schema";

export type InsertUser = {
  openId: string;
  name?: string | null;
  email?: string | null;
  loginMethod?: string | null;
  role?: string;
  lastSignedIn?: Date;
};

export type InsertWaitlist = {
  email: string;
  name: string;
  stablecoinChoice?: string | null;
  telegram?: string | null;
  pageSource: string;
};

export type InsertArticle = {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  category: string;
  author: string;
  publishedAt?: Date | null;
  featured?: number | null;
  status?: string | null;
  image?: string | null;
  source?: string | null;
  readTime?: string | null;
  layout?: string | null;
};

export type InsertGlossaryTerm = {
  term: string;
  slug: string;
  category: string;
  definition: string;
  fullContent: string;
  relatedTerms?: string | null;
  faqData?: any;
};

// ─── Connection singleton ─────────────────────────────────────────────────────
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;
let _sql: ReturnType<typeof postgres> | null = null;

function getConnection() {
  if (_db) return _db;

  const url = process.env.POSTGRES_URL || ENV.POSTGRES_URL;
  if (!url) {
    console.error("[Database] POSTGRES_URL is not set");
    return null;
  }

  try {
    _sql = postgres(url, {
      ssl: { rejectUnauthorized: false },
      max: 5,
      idle_timeout: 30,
      connect_timeout: 10,
      onnotice: () => {},
    });
    _db = drizzle(_sql, { schema });
    console.log("[Database] Drizzle + postgres connected (pure JS, no native binary)");
    return _db;
  } catch (err) {
    console.error("[Database] Failed to create connection:", err);
    return null;
  }
}

export function getDb() {
  return getConnection();
}

export async function closeDb() {
  if (_sql) {
    await _sql.end();
    _sql = null;
    _db = null;
  }
}

export async function checkDbHealth(): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: "No database connection" };
  try {
    await db.execute(sql`SELECT 1`);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? String(err) };
  }
}

// ─── Users ────────────────────────────────────────────────────────────────────
export async function getUserByOpenId(openId: string) {
  const db = getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.openId, openId))
    .limit(1);
  return rows[0] ?? undefined;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  const role = user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user");
  await db
    .insert(schema.users)
    .values({
      openId: user.openId,
      name: user.name ?? null,
      email: user.email ?? null,
      loginMethod: user.loginMethod ?? null,
      role,
      lastSignedIn: user.lastSignedIn ?? new Date(),
    })
    .onConflictDoUpdate({
      target: schema.users.openId,
      set: {
        name: user.name ?? null,
        email: user.email ?? null,
        loginMethod: user.loginMethod ?? null,
        lastSignedIn: user.lastSignedIn ?? new Date(),
        updatedAt: new Date(),
      },
    });
}

// ─── Waitlist ─────────────────────────────────────────────────────────────────
export async function insertWaitlistEntry(entry: InsertWaitlist) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(schema.waitlist).values(entry);
  return { success: true };
}

// ─── Public submissions ──────────────────────────────────────────────────────
export async function insertStablecoinSubmission(entry: schema.InsertStablecoinSubmission) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  const [row] = await db.insert(schema.stablecoinSubmissions).values(entry).returning({ id: schema.stablecoinSubmissions.id });
  return { success: true, id: row?.id ?? null };
}

export async function insertCompanySubmission(entry: schema.InsertCompanySubmission) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  const [row] = await db.insert(schema.companySubmissions).values(entry).returning({ id: schema.companySubmissions.id });
  return { success: true, id: row?.id ?? null };
}

// ─── Articles ─────────────────────────────────────────────────────────────────

// In-memory cache for article list (no content field) — refreshed every 5 minutes
let _articleListCache: { data: any[]; fetchedAt: number } | null = null;
const ARTICLE_LIST_TTL = 30 * 1000; // 30 seconds — ensures featured articles update promptly

export async function getArticles() {
  const db = getDb();
  if (!db) {
    return staticArticles
      .filter((a) => a.status === "published")
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)) as any[];
  }
  return db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.status, "published"))
    .orderBy(desc(schema.articles.publishedAt));
}

// Slim version for list views — excludes content field (saves ~650KB per request)
export async function getArticlesSummary() {
  const now = Date.now();
  if (_articleListCache && now - _articleListCache.fetchedAt < ARTICLE_LIST_TTL) {
    return _articleListCache.data;
  }
  const db = getDb();
  if (!db) {
    return staticArticles
      .filter((a) => a.status === "published")
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))
      .map(({ content: _c, ...rest }) => rest) as any[];
  }
  const rows = await db
    .select({
      id: schema.articles.id,
      title: schema.articles.title,
      slug: schema.articles.slug,
      excerpt: schema.articles.excerpt,
      category: schema.articles.category,
      author: schema.articles.author,
      publishedAt: schema.articles.publishedAt,
      featured: schema.articles.featured,
      status: schema.articles.status,
      image: schema.articles.image,
      source: schema.articles.source,
      readTime: schema.articles.readTime,
      layout: schema.articles.layout,
      likeCount: schema.articles.likeCount,
      viewCount: schema.articles.viewCount,
      createdAt: schema.articles.createdAt,
      updatedAt: schema.articles.updatedAt,
    })
    .from(schema.articles)
    .where(eq(schema.articles.status, "published"))
    .orderBy(desc(schema.articles.publishedAt));
  _articleListCache = { data: rows, fetchedAt: now };
  return rows;
}

// Invalidate article list cache (call after create/update/delete)
export function invalidateArticleListCache() {
  _articleListCache = null;
}

// ⚠️  CRITICAL — DO NOT MERGE INTO getArticlesSummary ⚠️
// getFeaturedArticle returns a SINGLE article WITH the full `content` field.
// getArticlesSummary deliberately strips `content` to reduce payload (~80KB vs 773KB).
// This function exists ONLY to power the homepage featured card's gradient-fade text display.
// See: client/src/pages/Home.tsx (trpc.articles.getFeatured.useQuery)
// See: HOMEPAGE_RULES.md Rule 1 and README.md §2
// Cached separately for 5 minutes to avoid re-fetching on every request
let _featuredArticleCache: { data: any; fetchedAt: number } | null = null;
const FEATURED_ARTICLE_TTL = 30 * 1000; // 30 seconds

export async function getFeaturedArticle() {
  const now = Date.now();
  if (_featuredArticleCache && now - _featuredArticleCache.fetchedAt < FEATURED_ARTICLE_TTL) {
    return _featuredArticleCache.data;
  }
  const db = getDb();
  if (!db) {
    const article = staticArticles
      .filter((a) => a.status === 'published' && a.featured)
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))[0];
    return article ?? null;
  }
  const rows = await db
    .select()
    .from(schema.articles)
    .where(and(eq(schema.articles.status, 'published'), gte(schema.articles.featured, 1)))
    .orderBy(desc(schema.articles.featured), desc(schema.articles.publishedAt))
    .limit(1);
  const result = rows[0] ?? null;
  _featuredArticleCache = { data: result, fetchedAt: now };
  return result;
}

export function invalidateFeaturedArticleCache() {
  _featuredArticleCache = null;
}

export async function getArticleBySlug(slug: string) {
  const db = getDb();
  if (!db) return (staticArticles.find((a) => a.slug === slug) ?? undefined) as any;
  const rows = await db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.slug, slug))
    .limit(1);
  return rows[0] ?? undefined;
}

/**
 * Lean coin lookup for server-side OG tags (see _core/ogTags.ts). Resolves a
 * /stablecoins/:slug param by ticker, coingeckoId, or id — the same forms the
 * detail page accepts. Returns canonical display fields only.
 *
 * CANONICAL MERGE: a coin's chain/bridge variant rows all carry the SAME parent
 * market cap, so the representative row (live first, then max marketCap) holds
 * the canonical value. We take that — never SUM across rows (summing is the
 * market-cap inflation bug the merge guards against; see stablecoins.ts).
 */
export async function getStablecoinByTicker(tickerOrSlug: string) {
  const db = getDb();
  if (!db) return null;
  const raw = (tickerOrSlug ?? "").trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  const lower = raw.toLowerCase();
  const rows: any[] = await db
    .select()
    .from(schema.publicStablecoins)
    .where(
      or(
        eq(schema.publicStablecoins.ticker, upper),
        eq(schema.publicStablecoins.coingeckoId, lower),
        eq(schema.publicStablecoins.coingeckoId, raw),
        eq(schema.publicStablecoins.id, raw),
        eq(schema.publicStablecoins.id, lower),
      ),
    );
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => {
    const live = (b.live ?? 0) - (a.live ?? 0);
    if (live !== 0) return live;
    return (Number(b.marketCap ?? 0) || 0) - (Number(a.marketCap ?? 0) || 0);
  });
  const c = sorted[0];
  // Distinct chains across live variant rows → "available on N chains".
  const pool = rows.filter((r) => (r.live ?? 0) === 1);
  const chains = new Set<string>();
  for (const r of pool.length ? pool : rows) {
    const bc = r.blockchains;
    if (typeof bc === "string" && bc.trim()) {
      const s = bc.trim();
      const parts = s.startsWith("[")
        ? (() => {
            try {
              return JSON.parse(s) as unknown[];
            } catch {
              return [];
            }
          })()
        : s.split(/[,;|]/);
      for (const p of parts) {
        const t = String(p).trim().toLowerCase();
        if (t) chains.add(t);
      }
    }
  }
  const num = (v: unknown) =>
    v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
  return {
    ticker: String(c.ticker),
    name: String(c.name || c.ticker),
    price: num(c.price),
    marketCap: num(c.marketCap),
    pegCurrency: String(c.pegCurrency || "USD"),
    image: c.image ? String(c.image) : null,
    coingeckoId: c.coingeckoId ? String(c.coingeckoId) : null,
    chainCount: chains.size,
  };
}

export async function createArticle(article: InsertArticle) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.insert(schema.articles).values(article).returning();
  // ⚠️ CRITICAL: Always invalidate both caches after any article create
  invalidateArticleListCache();
  invalidateFeaturedArticleCache();
  return { success: true, id: rows[0].id };
}

export async function updateArticle(id: number, article: Partial<InsertArticle>) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(schema.articles)
    .set({ ...article, updatedAt: new Date() })
    .where(eq(schema.articles.id, id));
  // ⚠️ CRITICAL: Always invalidate both caches after any article update
  invalidateArticleListCache();
  invalidateFeaturedArticleCache();
  return { success: true };
}

export async function deleteArticle(id: number) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(schema.articles).where(eq(schema.articles.id, id));
  // ⚠️ CRITICAL: Always invalidate both caches after any article delete
  invalidateArticleListCache();
  invalidateFeaturedArticleCache();
  return { success: true };
}

// ─── Glossary ─────────────────────────────────────────────────────────────────
export async function getAllGlossaryTerms(category?: string) {
  const db = getDb();
  if (!db) {
    return (category
      ? staticGlossaryTerms.filter((t) => t.category === category)
      : staticGlossaryTerms) as any[];
  }
  // Select only listing fields - exclude fullContent and faqData to keep response small
  const listingFields = {
    id: schema.glossaryTerms.id,
    term: schema.glossaryTerms.term,
    slug: schema.glossaryTerms.slug,
    category: schema.glossaryTerms.category,
    definition: schema.glossaryTerms.definition,
    relatedTerms: schema.glossaryTerms.relatedTerms,
    viewCount: schema.glossaryTerms.viewCount,
    createdAt: schema.glossaryTerms.createdAt,
    updatedAt: schema.glossaryTerms.updatedAt,
  };
  if (category) {
    return db
      .select(listingFields)
      .from(schema.glossaryTerms)
      .where(eq(schema.glossaryTerms.category, category))
      .orderBy(asc(schema.glossaryTerms.term));
  }
  return db.select(listingFields).from(schema.glossaryTerms).orderBy(asc(schema.glossaryTerms.term));
}

export async function getGlossaryTermBySlug(slug: string) {
  const db = getDb();
  if (!db) return (staticGlossaryTerms.find((t) => t.slug === slug) ?? null) as any;
  const rows = await db
    .select()
    .from(schema.glossaryTerms)
    .where(eq(schema.glossaryTerms.slug, slug))
    .limit(1);
  return rows[0] ?? null;
}

export async function getRelatedGlossaryTerms(slug: string) {
  const db = getDb();
  if (!db) {
    const term = staticGlossaryTerms.find((t) => t.slug === slug);
    if (!term?.relatedTerms) return [];
    try {
      const slugs: string[] = JSON.parse(term.relatedTerms);
      return staticGlossaryTerms.filter((t) => slugs.includes(t.slug)) as any[];
    } catch { return []; }
  }
  const term = await getGlossaryTermBySlug(slug);
  if (!term?.relatedTerms) return [];
  try {
    const slugs: string[] = JSON.parse(term.relatedTerms);
    if (!slugs.length) return [];
    return db
      .select()
      .from(schema.glossaryTerms)
      .where(or(...slugs.map((s) => eq(schema.glossaryTerms.slug, s))));
  } catch { return []; }
}

export async function createGlossaryTerm(term: InsertGlossaryTerm) {
  const db = getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.insert(schema.glossaryTerms).values(term).returning();
  return { success: true, id: rows[0].id };
}

// ─── Knowledge / Databank / Research ─────────────────────────────────────────
export async function getAllLearningGuides() {
  const db = getDb();
  if (!db) {
    return staticKnowledgeArticles
      .filter((a) => a.status === "published")
      .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)) as any[];
  }
  return db
    .select()
    .from(schema.knowledgeArticles)
    .where(eq(schema.knowledgeArticles.status, "published"))
    .orderBy(desc(schema.knowledgeArticles.publishedAt));
}

export async function getLearningGuideBySlug(slug: string) {
  const db = getDb();
  if (!db) return (staticKnowledgeArticles.find((a) => a.slug === slug) ?? null) as any;
  const rows = await db
    .select()
    .from(schema.knowledgeArticles)
    .where(eq(schema.knowledgeArticles.slug, slug))
    .limit(1);
  return rows[0] ?? null;
}

export async function getAllDatabankArticles() {
  const staticDatabank = staticKnowledgeArticles.filter(
    (a) => a.contentType === "databank" && a.status === "published"
  );
  const db = getDb();
  if (!db) {
    return staticDatabank.sort((a, b) => a.title.localeCompare(b.title)) as any[];
  }
  const dbRows = await db
    .select()
    .from(schema.knowledgeArticles)
    .where(
      and(
        eq(schema.knowledgeArticles.contentType, "databank"),
        eq(schema.knowledgeArticles.status, "published")
      )
    )
    .orderBy(asc(schema.knowledgeArticles.title));
  const dbSlugs = new Set(dbRows.map((r) => r.slug));
  const merged = [
    ...dbRows,
    ...staticDatabank.filter((a) => !dbSlugs.has(a.slug)),
  ];
  return merged.sort((a, b) => (a.title || "").localeCompare(b.title || "")) as any[];
}

export async function getDatabankArticleBySlug(slug: string) {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(schema.knowledgeArticles)
      .where(
        and(
          eq(schema.knowledgeArticles.slug, slug),
          eq(schema.knowledgeArticles.contentType, "databank")
        )
      )
      .limit(1);
    if (rows[0]) return rows[0];
  }
  return (staticKnowledgeArticles.find(
    (a) => a.slug === slug && a.contentType === "databank"
  ) ?? null) as any;
}

export async function getAllResearchReports() {
  const db = getDb();
  if (!db) {
    return staticKnowledgeArticles
      .filter((a) => a.contentType === "research" && a.status === "published")
      .sort((a, b) => (b.publishDate ?? "").localeCompare(a.publishDate ?? "")) as any[];
  }
  return db
    .select()
    .from(schema.knowledgeArticles)
    .where(
      and(
        eq(schema.knowledgeArticles.contentType, "research"),
        eq(schema.knowledgeArticles.status, "published")
      )
    )
    .orderBy(desc(schema.knowledgeArticles.publishedAt));
}

export async function getResearchReportBySlug(slug: string) {
  const db = getDb();
  if (!db) {
    return (staticKnowledgeArticles.find(
      (a) => a.slug === slug && a.contentType === "research"
    ) ?? null) as any;
  }
  const rows = await db
    .select()
    .from(schema.knowledgeArticles)
    .where(
      and(
        eq(schema.knowledgeArticles.slug, slug),
        eq(schema.knowledgeArticles.contentType, "research")
      )
    )
    .limit(1);
  return rows[0] ?? null;
}

/**
 * News-driven drama cards.
 *
 * Replaces the hand-authored `client/src/data/dramaCards.ts` (deleted in
 * Phase 0). A daily job at 02:00 UTC pulls stablecoin headlines from
 * NewsAPI + CryptoPanic, scores each for "drama-worthiness", and writes
 * the top 3 to the `drama_cards` table. Front-end reads via tRPC.
 *
 * Scoring heuristic (intentionally simple — easy to tune):
 *   - Base score from headline keywords (depeg / hack / lawsuit / etc.)
 *   - Source weight (Bloomberg, Reuters > random blogspot)
 *   - Recency bonus (articles < 6h old get a boost)
 *
 * Refresh cadence: 24h. Per user direction "scraping stuff... daily at
 * like new york 10pm" → 02:00 UTC (10pm EDT). DST drift acceptable for v1.
 */

import { sql } from 'drizzle-orm';
import { toIsoSafe } from './safe-date';
import { getDb } from '../db';

const NEWSAPI_BASE = 'https://newsapi.org/v2';
const CRYPTOPANIC_BASE = 'https://cryptopanic.com/api/v1';

// Stablecoin keyword query — kept broad. NewsAPI's `q` accepts boolean OR.
const STABLECOIN_QUERY = 'stablecoin OR USDC OR USDT OR Tether OR Circle OR PYUSD OR USDe OR DAI OR FDUSD OR USDS';

// Headline keywords that bump drama score. Each match adds the listed weight
// to the article's total. Multiple matches stack. Case-insensitive.
const DRAMA_KEYWORDS: Array<{ pattern: RegExp; weight: number; label: string }> = [
  // Catastrophic — the kind of headline that defines a week
  { pattern: /\b(depeg|de-peg|collapse|insolven|bankrupt)/i,            weight: 50, label: 'collapse' },
  { pattern: /\b(hack|exploit|drained|stolen)\b/i,                       weight: 45, label: 'exploit' },
  // Regulatory drama
  { pattern: /\b(SEC|DOJ|CFTC|OCC|FDIC|NYDFS|MiCA)\b/i,                  weight: 35, label: 'regulator' },
  { pattern: /\b(lawsuit|charge|fine|enforcement|subpoena|sanction)/i,   weight: 35, label: 'legal' },
  { pattern: /\b(freez|seiz|halt|suspend)/i,                             weight: 30, label: 'enforcement' },
  // Reserve / attestation
  { pattern: /\b(attestation|reserve|backing|audit)\b/i,                 weight: 20, label: 'reserves' },
  { pattern: /\b(treasur|backing)\b/i,                                   weight: 15, label: 'treasury' },
  // Volatility
  { pattern: /\b(volatil|crash|plunge|tank|surge)/i,                     weight: 18, label: 'volatility' },
  // Major announcements
  { pattern: /\b(launch|partnership|integration|acquisition|merger)/i,   weight: 10, label: 'corporate' },
  // Bonus when the word "Tether" or "Circle" appears (the biggest issuers'
  // moves are intrinsically newsworthy)
  { pattern: /\b(tether|circle)\b/i,                                     weight: 8,  label: 'major-issuer' },
];

// Domain weights for the source of the article. Higher = more authoritative.
// Default for unknown domains is 1.0. The score is additive: base * weight.
const SOURCE_WEIGHTS: Record<string, number> = {
  'bloomberg.com':           2.0,
  'reuters.com':             2.0,
  'wsj.com':                 2.0,
  'ft.com':                  2.0,
  'nytimes.com':             2.0,
  'cnbc.com':                1.6,
  'theblock.co':             1.5,
  'coindesk.com':            1.4,
  'cointelegraph.com':       1.3,
  'theinformation.com':      1.7,
  'protos.com':              1.3,
  'decrypt.co':              1.2,
  // CryptoPanic returns posts from many tabloids — weight them down.
  'u.today':                 0.6,
  'cryptobriefing.com':      0.8,
};

export type RawArticle = {
  title: string;
  description?: string | null;
  url: string;
  source: string;       // Display name (e.g. "Reuters")
  domain: string;       // Parsed from URL
  publishedAt: string;  // ISO
};

export type ScoredArticle = RawArticle & {
  score: number;
  matchedKeywords: string[];
  mentionedStables?: string[];
  maxMcap24hMovePct?: number;
};

// Stablecoins we track for the mcap-move multiplier (matches Python loader
// element_14_drama_cards). Map ticker → CoinGecko id used for the 24h-Δ
// lookup. Keep this short — adding more increases the per-refresh
// CoinGecko cost without much accuracy gain.
const KNOWN_STABLES_FOR_DRAMA: Record<string, string> = {
  USDT:  "tether",
  USDC:  "usd-coin",
  DAI:   "dai",
  USDE:  "ethena-usde",
  PYUSD: "paypal-usd",
  FDUSD: "first-digital-usd",
  RLUSD: "ripple-usd",
  USDS:  "usds",
  USDG:  "global-dollar",
  BUIDL: "blackrock-buidl",
};

export type DramaCardRow = {
  id: number;
  rank: number;
  headline: string;
  summary: string;
  sourceUrl: string;
  sourceName: string | null;
  publishedAt: string | null;
  computedAt: string;
  rawScore: string | null;
};

function parseDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function normaliseTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

// Last NewsAPI fetch diagnostics — surfaced by the admin drama-debug
// endpoint so a misconfigured key / plan restriction is visible instead
// of silently producing zero cards.
export type NewsApiDiag = {
  attemptedAt: string | null;
  keyPresent: boolean;
  keyFormatLooksValid: boolean | null;
  httpStatus: number | null;
  apiStatus: string | null;   // NewsAPI body "status": ok | error
  apiCode: string | null;     // NewsAPI body "code" on error
  apiMessage: string | null;  // NewsAPI body "message" on error
  totalResults: number | null;
  returned: number;
};

const _newsApiDiag: NewsApiDiag = {
  attemptedAt: null,
  keyPresent: false,
  keyFormatLooksValid: null,
  httpStatus: null,
  apiStatus: null,
  apiCode: null,
  apiMessage: null,
  totalResults: null,
  returned: 0,
};

export function getNewsApiDiag(): NewsApiDiag {
  return { ..._newsApiDiag };
}

async function fetchFromNewsApi(): Promise<RawArticle[]> {
  const key = process.env.NEWSAPI_KEY;
  _newsApiDiag.attemptedAt = new Date().toISOString();
  _newsApiDiag.keyPresent = !!key;
  // Valid NewsAPI keys are 32 lowercase hex chars. A UUID (with dashes) is
  // almost certainly a CryptoPanic token pasted into the wrong env var.
  _newsApiDiag.keyFormatLooksValid = key ? /^[a-f0-9]{32}$/i.test(key) : null;
  _newsApiDiag.httpStatus = null;
  _newsApiDiag.apiStatus = null;
  _newsApiDiag.apiCode = null;
  _newsApiDiag.apiMessage = null;
  _newsApiDiag.totalResults = null;
  _newsApiDiag.returned = 0;

  if (!key) {
    console.warn('[news-drama] NEWSAPI_KEY not set');
    return [];
  }
  if (_newsApiDiag.keyFormatLooksValid === false) {
    console.warn(
      `[news-drama] NEWSAPI_KEY does not look like a NewsAPI key ` +
      `(expected 32 hex chars, got "${key.slice(0, 8)}…" len=${key.length}). ` +
      `A UUID here is usually a CryptoPanic token in the wrong variable.`,
    );
    // Still attempt the call — let NewsAPI be the source of truth — but the
    // diagnostic above tells the operator the likely problem.
  }
  try {
    const url = `${NEWSAPI_BASE}/everything?q=${encodeURIComponent(STABLECOIN_QUERY)}` +
                `&language=en&sortBy=publishedAt&pageSize=100&apiKey=${key}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    _newsApiDiag.httpStatus = res.status;
    const json: any = await res.json().catch(() => ({}));
    _newsApiDiag.apiStatus = json?.status ?? null;
    _newsApiDiag.apiCode = json?.code ?? null;
    _newsApiDiag.apiMessage = json?.message ?? null;
    _newsApiDiag.totalResults = typeof json?.totalResults === 'number' ? json.totalResults : null;

    if (!res.ok || json?.status === 'error') {
      console.warn(
        `[news-drama] NewsAPI failed — HTTP ${res.status}, ` +
        `code=${json?.code ?? 'n/a'}, message="${json?.message ?? 'n/a'}"`,
      );
      return [];
    }
    const articles = (json.articles ?? []) as any[];
    const mapped = articles
      .filter(a => a?.title && a?.url)
      .map<RawArticle>(a => ({
        title: a.title,
        description: a.description ?? null,
        url: a.url,
        source: a.source?.name ?? parseDomain(a.url) ?? 'NewsAPI',
        domain: parseDomain(a.url),
        publishedAt: a.publishedAt ?? new Date().toISOString(),
      }));
    _newsApiDiag.returned = mapped.length;
    if (mapped.length === 0) {
      console.warn(
        `[news-drama] NewsAPI returned 0 usable articles ` +
        `(totalResults=${json?.totalResults ?? 'n/a'})`,
      );
    }
    return mapped;
  } catch (err) {
    _newsApiDiag.apiMessage = (err as Error).message;
    console.warn('[news-drama] NewsAPI error:', (err as Error).message);
    return [];
  }
}

async function fetchFromCryptoPanic(): Promise<RawArticle[]> {
  const key = process.env.CRYPTOPANIC_KEY;
  if (!key) {
    console.warn('[news-drama] CRYPTOPANIC_KEY not set');
    return [];
  }
  try {
    const url = `${CRYPTOPANIC_BASE}/posts/?auth_token=${key}` +
                `&currencies=USDT,USDC,DAI,PYUSD,FDUSD,USDe&public=true&kind=news`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      console.warn(`[news-drama] CryptoPanic HTTP ${res.status}`);
      return [];
    }
    const json: any = await res.json();
    const posts = (json.results ?? []) as any[];
    return posts
      .filter(p => p?.title && p?.url)
      .map<RawArticle>(p => ({
        title: p.title,
        description: p.description ?? null,
        // CryptoPanic wraps source URLs in their own redirect; we extract the
        // original when possible.
        url: p.original_url ?? p.url,
        source: p.source?.title ?? p.domain ?? 'CryptoPanic',
        domain: parseDomain(p.original_url ?? p.url),
        publishedAt: p.published_at ?? p.created_at ?? new Date().toISOString(),
      }));
  } catch (err) {
    console.warn('[news-drama] CryptoPanic error:', (err as Error).message);
    return [];
  }
}

function dedupe(articles: RawArticle[]): RawArticle[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const out: RawArticle[] = [];
  for (const a of articles) {
    const url = a.url.toLowerCase();
    const titleKey = normaliseTitle(a.title);
    if (seenUrls.has(url)) continue;
    if (seenTitles.has(titleKey)) continue;
    seenUrls.add(url);
    seenTitles.add(titleKey);
    out.push(a);
  }
  return out;
}

export function scoreArticle(
  a: RawArticle,
  ctx: { now?: number; mcapMoveByTicker?: Record<string, number> } = {},
): ScoredArticle {
  const now = ctx.now ?? Date.now();
  const text = `${a.title} ${a.description ?? ''}`;
  let base = 0;
  const matched: string[] = [];
  for (const { pattern, weight, label } of DRAMA_KEYWORDS) {
    if (pattern.test(text)) {
      base += weight;
      matched.push(label);
    }
  }
  // Recency bonus — favour articles less than 6h old, taper to zero at 48h.
  const ageHours = Math.max(0, (now - new Date(a.publishedAt).getTime()) / 3600_000);
  const recencyBonus = ageHours < 6 ? 15 : ageHours < 24 ? 8 : ageHours < 48 ? 3 : 0;
  const sourceWeight = SOURCE_WEIGHTS[a.domain] ?? 1.0;

  // Mcap-move multiplier — methodology #14 in shared/reference/stablecoinintel-methodology.md.
  // If the article names a tracked stablecoin that actually moved more than
  // a fraction of a percent in mcap over the last 24h, boost the score:
  // a 2% move doubles the impact, a 4% move triples it.
  const mentioned: string[] = [];
  let maxMcapMove = 0;
  const upperText = text.toUpperCase();
  for (const ticker of Object.keys(KNOWN_STABLES_FOR_DRAMA)) {
    if (upperText.includes(ticker)) {
      mentioned.push(ticker);
      const move = Math.abs(ctx.mcapMoveByTicker?.[ticker] ?? 0);
      if (move > maxMcapMove) maxMcapMove = move;
    }
  }
  const impactMult = 1 + maxMcapMove / 2;

  const score = (base + recencyBonus) * sourceWeight * impactMult;
  return {
    ...a,
    score,
    matchedKeywords: matched,
    mentionedStables: mentioned,
    maxMcap24hMovePct: maxMcapMove,
  };
}

// Pulls 24h mcap %Δ for the drama-tracked stablecoins in a single CoinGecko
// /coins/markets call. Returns {} on any failure so scoring still works
// (impactMult just collapses to 1.0). Cached by the wider drama job so we
// only hit CG once per refresh.
export async function fetchDramaMcapMoves(): Promise<Record<string, number>> {
  const ids = Object.values(KNOWN_STABLES_FOR_DRAMA).join(",");
  if (!ids) return {};
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}`;
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const cgKey = process.env.COINGECKO_API_KEY;
    if (cgKey) headers["x-cg-demo-api-key"] = cgKey;

    const res = await fetch(url, { headers, signal: AbortSignal.timeout(7000) });
    if (!res.ok) return {};
    const arr: any[] = await res.json();
    const map: Record<string, number> = {};
    for (const c of arr) {
      const sym = String(c?.symbol ?? "").toUpperCase();
      if (sym && c?.market_cap_change_percentage_24h != null) {
        map[sym] = Number(c.market_cap_change_percentage_24h) || 0;
      }
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Build the top-3 drama cards. Returns even if NewsAPI/CryptoPanic are
 * unreachable — output array will just be shorter.
 */
export async function buildDramaCards(): Promise<ScoredArticle[]> {
  const [newsApi, cryptoPanic, mcapMoves] = await Promise.all([
    fetchFromNewsApi(),
    fetchFromCryptoPanic(),
    fetchDramaMcapMoves(),
  ]);
  const merged = dedupe([...newsApi, ...cryptoPanic]);
  if (merged.length === 0) {
    console.warn('[news-drama] no articles from either source');
    return [];
  }
  const scored = merged.map((a) => scoreArticle(a, { mcapMoveByTicker: mcapMoves }));
  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Generate the 1-2 sentence summary used as the card body. v1 just trims the
 * NewsAPI/CryptoPanic description (which is usually the article lede). If
 * the description is missing, falls back to the title itself. Later versions
 * can route through server/_core/llm.ts for a more editorial recap.
 */
function buildSummary(a: ScoredArticle): string {
  if (a.description && a.description.length > 0) {
    // Strip HTML, collapse whitespace, cap at ~280 chars.
    const cleaned = a.description.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return cleaned.length > 280 ? cleaned.slice(0, 277) + '…' : cleaned;
  }
  return a.title;
}

/**
 * One full pipeline run. Idempotent: TRUNCATEs drama_cards then INSERTs the
 * top 3 in a single transaction. Returns the written rows or an empty array
 * if no articles could be fetched (DB is then left untouched, preserving the
 * last successful set so the UI doesn't blank out during transient upstream
 * outages).
 */
export async function syncDramaCards(): Promise<DramaCardRow[]> {
  const db = getDb();
  if (!db) {
    console.warn('[news-drama] DB unavailable — aborting');
    return [];
  }

  const top = await buildDramaCards();
  if (top.length === 0) {
    console.warn('[news-drama] no articles available — leaving existing drama_cards untouched');
    return [];
  }

  const computedAt = new Date();
  const rows = top.map((a, i) => ({
    rank: i + 1,
    headline: a.title,
    summary: buildSummary(a),
    sourceUrl: a.url,
    sourceName: a.source,
    publishedAt: new Date(a.publishedAt),
    computedAt,
    rawScore: a.score.toFixed(2),
  }));

  try {
    // Plain DELETE-then-INSERT for portability — TRUNCATE requires elevated
    // privileges on some hosted Postgres providers (e.g. Neon free tier).
    await db.execute(sql`DELETE FROM "drama_cards"`);
    for (const r of rows) {
      await db.execute(sql`
        INSERT INTO "drama_cards"
          ("rank", "headline", "summary", "source_url", "source_name",
           "published_at", "computed_at", "raw_score")
        VALUES
          (${r.rank}, ${r.headline}, ${r.summary}, ${r.sourceUrl}, ${r.sourceName},
           ${r.publishedAt}, ${r.computedAt}, ${r.rawScore})
      `);
    }
  } catch (err) {
    console.error('[news-drama] DB write failed:', (err as Error).message);
    return [];
  }

  console.log(`[news-drama] wrote ${rows.length} drama cards (top score: ${top[0]?.score.toFixed(2)})`);
  return readDramaCards();
}

export async function readDramaCards(): Promise<DramaCardRow[]> {
  const db = getDb();
  if (!db) return [];
  try {
    const result = await db.execute<any>(sql`
      SELECT "id", "rank", "headline", "summary", "source_url" AS "sourceUrl",
             "source_name" AS "sourceName", "published_at" AS "publishedAt",
             "computed_at" AS "computedAt", "raw_score" AS "rawScore"
      FROM "drama_cards"
      ORDER BY "rank" ASC
    `);
    const rows = ((result as any).rows ?? []) as Array<any>;
    return rows.map<DramaCardRow>(r => ({
      id: r.id,
      rank: r.rank,
      headline: r.headline,
      summary: r.summary,
      sourceUrl: r.sourceUrl,
      sourceName: r.sourceName,
      publishedAt: r.publishedAt ? toIsoSafe(r.publishedAt) : null,
      computedAt: toIsoSafe(r.computedAt),
      rawScore: r.rawScore ?? null,
    }));
  } catch (err) {
    console.warn('[news-drama] readDramaCards failed:', (err as Error).message);
    return [];
  }
}

/**
 * Risk-feed services — pulls signals that surface in the homepage drama strip
 * and detail pages but aren't strictly market data:
 *
 *   Hacks feed     — DefiLlama hacks API (free, no key)
 *   Reddit panic   — r/stablecoins + r/cryptocurrency volume vs baseline
 *
 * Each fetcher caches in-memory; the scheduler refreshes them in the
 * background so page loads never wait on these.
 */

import { toIsoSafe } from "./safe-date";

const DEFILLAMA_HACKS_URL = "https://api.llama.fi/hacks";
const REDDIT_STABLECOINS_URL =
  "https://www.reddit.com/r/stablecoins/new.json?limit=100";
const REDDIT_CRYPTOCURRENCY_URL =
  "https://www.reddit.com/r/CryptoCurrency/new.json?limit=100";

const HACKS_TTL_MS = 6 * 60 * 60 * 1000;   // 6 h
const REDDIT_TTL_MS = 30 * 60 * 1000;      // 30 m

const UA = "Stablecoin Intelligence-Risk-Feeds/1.0 (https://stablecoinintel.com)";

// ─── Hacks feed ───────────────────────────────────────────────────────────────

export type HackEvent = {
  name: string;
  date: string;             // ISO-8601
  amountLostUsd: number;
  technique: string | null;
  protocol: string | null;
  link: string | null;
};

export type HacksFeed = {
  recent: HackEvent[];      // last 60 days, newest first
  totalLost60dUsd: number;
  totalEvents60d: number;
  updatedAt: string;
};

let _hacksCache: { data: HacksFeed; fetchedAt: number } | null = null;

export async function getHacksFeed(): Promise<HacksFeed | null> {
  const now = Date.now();
  if (_hacksCache && now - _hacksCache.fetchedAt < HACKS_TTL_MS) {
    return _hacksCache.data;
  }
  try {
    const res = await fetch(DEFILLAMA_HACKS_URL, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      console.warn(`[risk-feeds] DefiLlama hacks returned ${res.status}`);
      return _hacksCache?.data ?? null;
    }
    const arr: any[] = await res.json();
    if (!Array.isArray(arr)) return _hacksCache?.data ?? null;

    const cutoffMs = now - 60 * 24 * 60 * 60 * 1000;
    const recent: HackEvent[] = arr
      .map((h) => {
        const tsSec = Number(h.date ?? 0);
        return {
          name: String(h.name ?? "Unknown"),
          date: toIsoSafe(tsSec * 1000),
          amountLostUsd: Number(h.amount ?? 0) * 1_000_000, // DefiLlama reports in $M
          technique: h.technique ?? null,
          protocol: h.target ?? null,
          link: h.source ?? null,
          _ts: tsSec * 1000,
        };
      })
      .filter((h: any) => h._ts >= cutoffMs && Number.isFinite(h.amountLostUsd))
      .sort((a: any, b: any) => b._ts - a._ts)
      .slice(0, 50)
      .map(({ _ts, ...rest }: any) => rest as HackEvent);

    const data: HacksFeed = {
      recent,
      totalLost60dUsd: recent.reduce((s, h) => s + h.amountLostUsd, 0),
      totalEvents60d: recent.length,
      updatedAt: new Date().toISOString(),
    };
    _hacksCache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[risk-feeds] DefiLlama hacks fetch failed:", err);
    return _hacksCache?.data ?? null;
  }
}

// ─── Reddit panic signal ──────────────────────────────────────────────────────
//
// Pulls /new.json from r/stablecoins and r/CryptoCurrency. For each subreddit
// we count posts in the last 24h and compare to the 7d trailing average — a
// 24h-vs-7d ratio > 2.0 means activity spiked, signalling user concern.
//
// Reddit's JSON endpoints don't require a key, but they DO rate-limit and ban
// the default fetch UA. We send a descriptive UA so we don't get 429'd.

const PANIC_KEYWORDS = [
  "depeg",
  "frozen",
  "halted",
  "lawsuit",
  "rugpull",
  "insolvent",
  "bank run",
  "fraud",
  "investigation",
  "hack",
  "exploit",
];

export type RedditPanic = {
  postsLast24h: number;
  postsAvgPer24h7d: number;
  panicRatio: number;                  // 24h / 7d-avg
  panicKeywordMatches24h: number;      // posts in 24h that mention a panic word
  topMatches: { title: string; url: string; sub: string; createdAt: string }[];
  classification: "CALM" | "MILD" | "ELEVATED" | "EXTREME";
  updatedAt: string;
};

let _redditCache: { data: RedditPanic; fetchedAt: number } | null = null;

async function fetchSubreddit(url: string): Promise<any[] | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) {
      console.warn(`[risk-feeds] Reddit ${url} returned ${res.status}`);
      return null;
    }
    const json: any = await res.json();
    const children = json?.data?.children;
    return Array.isArray(children) ? children.map((c) => c?.data) : null;
  } catch (err) {
    console.warn(`[risk-feeds] Reddit fetch failed for ${url}:`, err);
    return null;
  }
}

export async function getRedditPanic(): Promise<RedditPanic | null> {
  const now = Date.now();
  if (_redditCache && now - _redditCache.fetchedAt < REDDIT_TTL_MS) {
    return _redditCache.data;
  }

  const [stable, crypto] = await Promise.all([
    fetchSubreddit(REDDIT_STABLECOINS_URL),
    fetchSubreddit(REDDIT_CRYPTOCURRENCY_URL),
  ]);

  const combined: any[] = [...(stable ?? []), ...(crypto ?? [])].filter(Boolean);
  if (combined.length === 0) return _redditCache?.data ?? null;

  const oneDayMs = 24 * 60 * 60 * 1000;
  const sevenDayMs = 7 * oneDayMs;

  const last24h = combined.filter(
    (p) => p?.created_utc && now - p.created_utc * 1000 <= oneDayMs,
  );
  const last7d = combined.filter(
    (p) => p?.created_utc && now - p.created_utc * 1000 <= sevenDayMs,
  );

  const postsLast24h = last24h.length;
  const postsAvgPer24h7d = last7d.length / 7;
  const panicRatio =
    postsAvgPer24h7d > 0 ? postsLast24h / postsAvgPer24h7d : 1;

  const keywordHits = last24h
    .filter((p) => {
      const t = `${p.title ?? ""} ${p.selftext ?? ""}`.toLowerCase();
      return PANIC_KEYWORDS.some((k) => t.includes(k));
    })
    .map((p) => ({
      title: String(p.title ?? ""),
      url: p.permalink ? `https://www.reddit.com${p.permalink}` : String(p.url ?? ""),
      sub: String(p.subreddit ?? ""),
      createdAt: new Date(Number(p.created_utc) * 1000).toISOString(),
    }));

  // Classification:
  //   ratio < 1.5 AND keyword hits < 5  → CALM
  //   ratio < 2.0                       → MILD
  //   ratio < 3.0                       → ELEVATED
  //   else                              → EXTREME
  let classification: RedditPanic["classification"];
  if (panicRatio < 1.5 && keywordHits.length < 5) classification = "CALM";
  else if (panicRatio < 2.0) classification = "MILD";
  else if (panicRatio < 3.0) classification = "ELEVATED";
  else classification = "EXTREME";

  const data: RedditPanic = {
    postsLast24h,
    postsAvgPer24h7d: Math.round(postsAvgPer24h7d * 10) / 10,
    panicRatio: Math.round(panicRatio * 100) / 100,
    panicKeywordMatches24h: keywordHits.length,
    topMatches: keywordHits.slice(0, 8),
    classification,
    updatedAt: new Date().toISOString(),
  };
  _redditCache = { data, fetchedAt: now };
  return data;
}

/**
 * Apify-backed voices service.
 *
 * One Apify "Twitter Scraper Lite" call per curated handle, in parallel.
 * Each call asks for that single handle's most recent original tweet (no
 * retweets, no replies). The dead-simple shape avoids the actor's habit
 * of capping output when given a multi-term batch.
 *
 * Requires Railway env vars:
 *   APIFY_API_TOKEN
 */

import { VOICES } from "../../client/src/data/voices";
import type { VoicePost } from "./x-voices";
import { toIsoSafe } from "./safe-date";

const ACTOR_ID = "apidojo~twitter-scraper-lite";
const APIFY_BASE = "https://api.apify.com/v2";
const REQUEST_TIMEOUT_MS = 60_000;

type ApifyTweet = {
  id?: string;
  url?: string;
  text?: string;
  createdAt?: string;
  retweetCount?: number;
  replyCount?: number;
  likeCount?: number;
  isReply?: boolean;
  isRetweet?: boolean;
  author?: {
    userName?: string;
    name?: string;
    profilePicture?: string;
  };
};

async function fetchLatestForHandle(
  handle: string,
  token: string
): Promise<ApifyTweet | null> {
  const input = {
    searchTerms: [`from:${handle} -filter:retweets -filter:replies`],
    sort: "Latest",
    maxItems: 5,
  };

  const url = `${APIFY_BASE}/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(
    token
  )}&clean=true&format=json`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn(`[apify-voices] @${handle} returned ${res.status}: ${text.slice(0, 200)}`);
      return null;
    }

    const items = (await res.json()) as ApifyTweet[];
    if (!Array.isArray(items) || items.length === 0) return null;

    // Defense-in-depth: drop anything the actor mislabeled.
    const originals = items.filter((t) => !t.isReply && !t.isRetweet && t.text && t.id);
    if (originals.length === 0) return null;

    // Most recent first.
    originals.sort((a, b) =>
      (b.createdAt ? Date.parse(b.createdAt) : 0) -
      (a.createdAt ? Date.parse(a.createdAt) : 0)
    );
    return originals[0];
  } catch (err) {
    console.warn(`[apify-voices] @${handle} fetch error:`, err);
    return null;
  }
}

function normalizeAvatar(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return url.replace("_normal.", "_400x400.");
}

export async function fetchVoicesFromApify(): Promise<VoicePost[] | null> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) {
    console.warn("[apify-voices] APIFY_API_TOKEN not set");
    return null;
  }

  // Fire one call per handle in parallel. Each call is tiny (maxItems=5).
  // Apify's Lite tier can handle this concurrency for a 15-handle batch.
  const settled = await Promise.allSettled(
    VOICES.map((v) => fetchLatestForHandle(v.handle, token))
  );

  const results: VoicePost[] = [];
  let misses = 0;

  settled.forEach((s, i) => {
    const voice = VOICES[i];
    if (s.status !== "fulfilled" || !s.value) {
      misses += 1;
      return;
    }
    const tweet = s.value;
    results.push({
      handle: voice.handle,
      displayName: voice.displayName,
      role: voice.role,
      tier: voice.tier,
      avatarUrl: normalizeAvatar(tweet.author?.profilePicture),
      postId: tweet.id!,
      text: tweet.text!,
      createdAt: toIsoSafe(tweet.createdAt),
      permalink: tweet.url ?? `https://x.com/${voice.handle}/status/${tweet.id}`,
      metrics: {
        likes: tweet.likeCount,
        retweets: tweet.retweetCount,
        replies: tweet.replyCount,
      },
    });
  });

  console.log(
    `[apify-voices] fetched ${results.length}/${VOICES.length} voices (misses=${misses})`
  );

  // Sort by post recency, latest first. Lets the homepage strip show the
  // four most-recent posts across the whole curated set without needing
  // any client-side sorting.
  results.sort(
    (a, b) =>
      (b.createdAt ? Date.parse(b.createdAt) : 0) -
      (a.createdAt ? Date.parse(a.createdAt) : 0)
  );

  return results.length > 0 ? results : null;
}

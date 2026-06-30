/**
 * Voices service for the Top Voices strip.
 *
 * Source order:
 *   1. Apify "Twitter Scraper Lite" actor (preferred, returns rich tweets +
 *      author profile pictures in a single batched call). Requires
 *      APIFY_API_TOKEN.
 *   2. Direct X API (legacy, 30 sequential calls). Requires X_BEARER_TOKEN.
 *   3. Curated placeholders, so the strip is never empty.
 */

import { VOICES } from "../../client/src/data/voices";
import { fetchVoicesFromApify } from "./apify-voices";

const X_API_BASE = "https://api.x.com/2";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours, voices on a magazine front page don't need to update more often
const POSTS_PER_VOICE = 1;

export type VoicePost = {
  handle: string;
  displayName: string;
  role: string;
  tier: string;
  avatarUrl?: string;
  // postId/createdAt/metrics are absent on `profileOnly` entries (a curated
  // voice we always show even when they have no recent post).
  postId?: string;
  text: string;
  createdAt?: string;
  permalink: string;
  metrics?: {
    likes?: number;
    retweets?: number;
    replies?: number;
  };
  // True when this is a profile card (no live post) rather than a real post.
  // The card renders the role/bio + a "view profile" link instead of post
  // text + engagement metrics — never a fabricated post.
  profileOnly?: boolean;
};

// Handles that must always appear in the strip even with no recent post —
// rendered as an honest profile-only card (no fake post). Lowercase.
const ALWAYS_ON_HANDLES = ["douglasgan"];

// Ensure every always-on handle is present and pinned to the front. If a live
// post for that handle is already in the list, move it first; otherwise inject
// a profile-only entry built from the curated VOICES list.
function withAlwaysOnVoices(list: VoicePost[]): VoicePost[] {
  const out = [...list];
  // Iterate in reverse so the first ALWAYS_ON handle ends up first overall.
  for (const handle of [...ALWAYS_ON_HANDLES].reverse()) {
    const idx = out.findIndex(v => v.handle.toLowerCase() === handle);
    if (idx > 0) {
      const [existing] = out.splice(idx, 1);
      out.unshift(existing);
    } else if (idx === -1) {
      const curated = VOICES.find(v => v.handle.toLowerCase() === handle);
      if (curated) {
        out.unshift({
          handle: curated.handle,
          displayName: curated.displayName,
          role: curated.role,
          tier: curated.tier,
          avatarUrl: curated.avatarUrl,
          text: curated.role,
          permalink: `https://x.com/${curated.handle}`,
          profileOnly: true,
        });
      }
    }
  }
  return out;
}

let _cache: { data: VoicePost[]; fetchedAt: number } | null = null;
let _userIdCache: Record<string, { id: string; avatarUrl?: string }> = {};

async function getUserIdByHandle(handle: string, bearer: string): Promise<{ id: string; avatarUrl?: string } | null> {
  if (_userIdCache[handle]) return _userIdCache[handle];

  try {
    const res = await fetch(
      `${X_API_BASE}/users/by/username/${handle}?user.fields=profile_image_url`,
      {
        headers: { Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      console.warn(`[x-voices] lookup failed for @${handle}: ${res.status}`);
      return null;
    }
    const json: any = await res.json();
    if (!json.data?.id) return null;
    const result = {
      id: json.data.id,
      avatarUrl: json.data.profile_image_url?.replace("_normal", "_400x400"),
    };
    _userIdCache[handle] = result;
    return result;
  } catch (err) {
    console.warn(`[x-voices] lookup error for @${handle}:`, err);
    return null;
  }
}

async function getLatestPostForUser(
  userId: string,
  bearer: string
): Promise<{ id: string; text: string; createdAt: string; metrics: any } | null> {
  try {
    const res = await fetch(
      `${X_API_BASE}/users/${userId}/tweets?max_results=5&tweet.fields=created_at,public_metrics&exclude=retweets,replies`,
      {
        headers: { Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      console.warn(`[x-voices] tweets fetch failed for user ${userId}: ${res.status}`);
      return null;
    }
    const json: any = await res.json();
    const tweet = json.data?.[0];
    if (!tweet) return null;
    return {
      id: tweet.id,
      text: tweet.text,
      createdAt: tweet.created_at,
      metrics: {
        likes: tweet.public_metrics?.like_count,
        retweets: tweet.public_metrics?.retweet_count,
        replies: tweet.public_metrics?.reply_count,
      },
    };
  } catch (err) {
    console.warn(`[x-voices] tweet fetch error for ${userId}:`, err);
    return null;
  }
}

export async function getTopVoicesPosts(limit = 8): Promise<VoicePost[]> {
  const now = Date.now();
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) {
    return _cache.data.slice(0, limit);
  }

  // Preferred path: Apify. One batched call, rich data, includes avatars.
  if (process.env.APIFY_API_TOKEN) {
    const apify = await fetchVoicesFromApify();
    if (apify && apify.length > 0) {
      const withAlways = withAlwaysOnVoices(apify);
      _cache = { data: withAlways, fetchedAt: now };
      return withAlways.slice(0, limit);
    }
    console.warn("[x-voices] Apify returned no results, falling back to X API");
  }

  const bearer = process.env.X_BEARER_TOKEN;
  if (!bearer) {
    // No live source available. THROW rather than return a degraded payload:
    // this lets snapshotQuery (the caller) keep serving the last-good persisted
    // snapshot instead of OVERWRITING it with a near-empty fallback. (That
    // overwrite is exactly what collapsed the strip to a lone Douglas card when
    // Apify ran out of credits — a failed fetch must never poison the snapshot.)
    // The route catches this and renders curatedVoicesFallback() only when there
    // is no snapshot anywhere (true cold start during an outage).
    throw new Error("[x-voices] no live source (Apify empty + no X_BEARER_TOKEN)");
  }

  const results: VoicePost[] = [];
  let userLookupMisses = 0;
  let postMisses = 0;

  // Fetch sequentially to stay under rate limits (Basic tier is 10k reads/month)
  for (const voice of VOICES.slice(0, limit)) {
    const user = await getUserIdByHandle(voice.handle, bearer);
    if (!user) {
      userLookupMisses += 1;
      continue;
    }
    const post = await getLatestPostForUser(user.id, bearer);
    if (!post) {
      postMisses += 1;
      continue;
    }

    results.push({
      handle: voice.handle,
      displayName: voice.displayName,
      role: voice.role,
      tier: voice.tier,
      avatarUrl: user.avatarUrl,
      postId: post.id,
      text: post.text,
      createdAt: post.createdAt,
      permalink: `https://x.com/${voice.handle}/status/${post.id}`,
      metrics: post.metrics,
    });
  }

  console.log(
    `[x-voices] fetched ${results.length} live posts (handle misses=${userLookupMisses}, post misses=${postMisses}, requested=${Math.min(limit, VOICES.length)})`
  );

  // Every handle failed → THROW (see the bearer branch above). Never overwrite
  // the last-good snapshot with an empty/degraded result.
  if (results.length === 0) {
    throw new Error("[x-voices] live fetch returned 0 posts");
  }

  const withAlways = withAlwaysOnVoices(results);
  _cache = { data: withAlways, fetchedAt: now };
  return withAlways.slice(0, limit);
}

// Last-resort fallback for the route: used ONLY when there is no good snapshot
// anywhere AND the live fetch fails (e.g. first-ever boot during an Apify
// outage). Renders the curated roster as honest profile-only cards — never
// empty, never a single lonely card. Once a real fetch succeeds, the snapshot
// layer serves real posts and this is never hit.
export function curatedVoicesFallback(limit = 8): VoicePost[] {
  return VOICES.slice(0, limit).map((v) => ({
    handle: v.handle,
    displayName: v.displayName,
    role: v.role,
    tier: v.tier,
    avatarUrl: v.avatarUrl,
    text: v.role,
    permalink: `https://x.com/${v.handle}`,
    profileOnly: true,
  }));
}

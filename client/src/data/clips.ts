/**
 * Clip inventory, educational + drama clips, served from our R2 CDN.
 *
 * Series:
 *   stablecoin-101    onboarding educational, 6 clips
 *   agentic-economy   AI agents and stablecoin payments, 6 clips
 *   more series to come
 *
 * To add a new clip:
 *   1. Upload the .mp4 to the R2 `stablecoinintel-media` bucket under videos/
 *   2. Add an entry to CLIPS below using the public URL ($CDN_BASE_URL/videos/...)
 *   3. Set series + anchorSlug so it groups + auto-embeds correctly
 */

import type { Clip } from "@/components/ClipCard";

export type ClipSeries = "stablecoin-101" | "agentic-economy";

export type SeedClip = Clip & {
  series?: ClipSeries;
  /** Index within the series (1-based), used for series ordering. */
  seriesIndex?: number;
  /** Slug of glossary term or knowledge article this clip explains. */
  anchorSlug?: string;
  anchorType?: "glossary" | "knowledge" | "stablecoin" | "news";
  publishedAt?: string;
};

export const CLIPS: SeedClip[] = [
  // Stablecoin 101 series
  {
    slug: "what-is-a-stablecoin",
    title: "What is a stablecoin?",
    videoUrl: "https://cdn.example.com/videos/LIbDyfoFZcyyoEeI.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "A stablecoin is a digital dollar that holds a steady value on the internet.",
    series: "stablecoin-101",
    seriesIndex: 1,
    anchorSlug: "stablecoin",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "how-it-moves",
    title: "How a stablecoin moves between wallets",
    videoUrl: "https://cdn.example.com/videos/IEwIZuMLBkLDMjYE.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Stablecoins ride the same blockchain rails as any other crypto, the difference is the price holds still.",
    series: "stablecoin-101",
    seriesIndex: 2,
    anchorSlug: "blockchain",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "who-issues-stablecoins",
    title: "Who actually issues a stablecoin?",
    videoUrl: "https://cdn.example.com/videos/iGCUrqnYEYgTwLXE.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Companies like Circle, Tether, and Paxos issue stablecoins by holding cash and short-term Treasuries as reserves.",
    series: "stablecoin-101",
    seriesIndex: 3,
    anchorSlug: "issuer",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "why-governments-care",
    title: "Why governments care about stablecoins",
    videoUrl: "https://cdn.example.com/videos/iPaHTWAhNgrIpdYn.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Stablecoins extend the dollar around the world, which matters for monetary policy, capital flows, and financial stability.",
    series: "stablecoin-101",
    seriesIndex: 4,
    anchorSlug: "regulation",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "programmable-money",
    title: "Programmable money, what stablecoins unlock",
    videoUrl: "https://cdn.example.com/videos/kQJlhziFwClfKsmL.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Stablecoins let software move money on its own, opening payments, payroll, and savings to anyone with a wallet.",
    series: "stablecoin-101",
    seriesIndex: 5,
    anchorSlug: "smart-contract",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "agentic-commerce",
    title: "Agentic commerce, when AI starts spending",
    videoUrl: "https://cdn.example.com/videos/GSxbgOfpsisugYJE.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "AI agents need a way to pay each other in real time. Stablecoins give them rails that work 24/7 with instant settlement.",
    series: "stablecoin-101",
    seriesIndex: 6,
    anchorSlug: "agentic-commerce",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },

  // Agentic Economy series
  {
    slug: "what-is-an-ai-agent",
    title: "What is an AI agent?",
    videoUrl: "https://cdn.example.com/videos/yRZvMINgEFTMMeOZ.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "An AI agent is software that decides and acts on its own, which means it also needs to handle its own money.",
    series: "agentic-economy",
    seriesIndex: 1,
    anchorSlug: "ai-agent",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },
  {
    slug: "the-impossibility",
    title: "Why agents can't use credit cards",
    videoUrl: "https://cdn.example.com/videos/YFINjUWolzemtggG.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Card networks rely on a human approving each charge. AI agents need a payment system designed for software.",
    series: "agentic-economy",
    seriesIndex: 2,
    anchorSlug: "agentic-payments",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },
  {
    slug: "stablecoin-rails",
    title: "Why agents settle on stablecoin rails",
    videoUrl: "https://cdn.example.com/videos/RDoDGJLcVTzJbByN.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Stablecoins offer 24/7 settlement, programmable rules, and final payments. That is the exact set of properties an AI agent needs.",
    series: "agentic-economy",
    seriesIndex: 3,
    anchorSlug: "settlement",
    anchorType: "glossary",
    publishedAt: "2026-05-11",
  },
  {
    slug: "the-protocols",
    title: "The protocols making agentic payments work",
    videoUrl: "https://cdn.example.com/videos/iatXqbVSsOfDxoyz.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Three protocols are leading the agentic payments stack: x402 from Coinbase, AP2 from Google, and ACP from the Visa partnership.",
    series: "agentic-economy",
    seriesIndex: 4,
    anchorSlug: "agentic-protocols",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },
  {
    slug: "real-deployments",
    title: "Real agent and stablecoin deployments today",
    videoUrl: "https://cdn.example.com/videos/whmRpqQZOIoeuHQs.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "Skyfire, Coinbase, and the Visa and Stripe partnerships have already shipped live agentic payment systems.",
    series: "agentic-economy",
    seriesIndex: 5,
    anchorSlug: "agentic-deployments",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },
  {
    slug: "the-next-move",
    title: "What comes next in the agentic economy",
    videoUrl: "https://cdn.example.com/videos/sWxgSSnFdjOKFKFb.mp4",
    badge: "ORIGINAL",
    attribution: "Stablecoin Intelligence",
    stablecoinintelTake: "The next wave of work is around agent identity, accounting, and regulation, the parts that come after the rails work.",
    series: "agentic-economy",
    seriesIndex: 6,
    anchorSlug: "agentic-future",
    anchorType: "knowledge",
    publishedAt: "2026-05-11",
  },
];

export function getClipsForHomeRail(limit = 8): SeedClip[] {
  // Mix series, alternate stablecoin-101 and agentic-economy for visual variety
  const s101 = CLIPS.filter((c) => c.series === "stablecoin-101");
  const agentic = CLIPS.filter((c) => c.series === "agentic-economy");
  const interleaved: SeedClip[] = [];
  for (let i = 0; i < Math.max(s101.length, agentic.length); i++) {
    if (s101[i]) interleaved.push(s101[i]);
    if (agentic[i]) interleaved.push(agentic[i]);
  }
  return interleaved.slice(0, limit);
}

export function getClipBySlug(slug: string): SeedClip | undefined {
  return CLIPS.find((c) => c.slug === slug);
}

export function getHeroClip(): SeedClip | undefined {
  return CLIPS[0];
}

export function getClipsBySeries(series: ClipSeries): SeedClip[] {
  return CLIPS.filter((c) => c.series === series).sort(
    (a, b) => (a.seriesIndex ?? 0) - (b.seriesIndex ?? 0)
  );
}

export function getClipForAnchor(
  anchorSlug: string,
  anchorType: SeedClip["anchorType"]
): SeedClip | undefined {
  return CLIPS.find((c) => c.anchorSlug === anchorSlug && c.anchorType === anchorType);
}

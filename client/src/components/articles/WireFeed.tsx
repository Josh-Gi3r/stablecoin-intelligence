import { useMemo, useState } from "react";
import { posterFor } from "@/lib/articleMedia";
import { imgResized } from "@/lib/img";
import { Link } from "wouter";
import { ArrowUpDown, Clock, TrendingUp, Mic, BarChart3, Video, Flame, ExternalLink } from "lucide-react";

import { VoiceCard, type VoiceCardData } from "@/components/articles/VoiceCard";
import { PollCard } from "@/components/articles/PollCard";
import { AMACard } from "@/components/articles/AMACard";
import { ClipCard, type Clip } from "@/components/ClipCard";
import { ClipPlayerModal } from "@/components/ClipPlayerModal";
import { POLLS } from "@/data/polls";
import { AMA_CARDS } from "@/data/amaCards";
// Drama cards were hand-authored fake-live stories with synthetic timestamps.
// Removed in Phase 0 of the rebuild. Phase 3 reintroduces drama as a real
// news-API + scraping pipeline served from `drama.getCurrent` tRPC.

// Content-type chips. "all" is the reset; the rest are ADDITIVE (multi-select
// union) — see the filter logic below.
type WireFilter = "all" | "articles" | "voices" | "clips" | "polls" | "ama" | "drama";
type WireContentType = Exclude<WireFilter, "all">;
type WireSort = "newest" | "trending";

export type DramaCardData = {
  id: number | string;
  rank: number;
  headline: string;
  summary: string;
  sourceUrl: string;
  sourceName?: string | null;
  publishedAt?: string | null;
  computedAt?: string | null;
};

export type WireArticle = {
  id: number;
  slug: string;
  title: string;
  excerpt?: string | null;
  image?: string | null;
  category?: string | null;
  publishedAt?: string | Date | null;
  createdAt?: string | Date | null;
  viewCount?: number | null;
  featured?: boolean | null;
};

type WireItem =
  | { kind: "article"; ts: number; engagement: number; data: WireArticle }
  | { kind: "voice"; ts: number; engagement: number; data: VoiceCardData }
  | { kind: "clip"; ts: number; engagement: number; data: Clip }
  | { kind: "poll"; ts: number; engagement: number; data: (typeof POLLS)[number] }
  | { kind: "ama"; ts: number; engagement: number; data: (typeof AMA_CARDS)[number] }
  | { kind: "drama"; ts: number; engagement: number; data: DramaCardData };

// Maps a WireItem.kind to the content-type chip that selects it.
const KIND_TO_CHIP: Record<WireItem["kind"], WireContentType> = {
  article: "articles",
  voice: "voices",
  clip: "clips",
  poll: "polls",
  ama: "ama",
  drama: "drama",
};

const CHIPS: { id: WireFilter; label: string; icon: typeof Mic | null }[] = [
  { id: "all", label: "All", icon: null },
  { id: "articles", label: "Articles", icon: null },
  { id: "voices", label: "Voices", icon: Mic },
  { id: "clips", label: "Clips", icon: Video },
  { id: "polls", label: "Polls", icon: BarChart3 },
  { id: "ama", label: "AMA", icon: Mic },
  { id: "drama", label: "Drama", icon: Flame },
];

function articleTimestamp(a: WireArticle): number {
  const ts = a.publishedAt ?? a.createdAt;
  if (!ts) return 0;
  return new Date(ts).getTime();
}

function voiceEngagement(v: VoiceCardData): number {
  const m = (v as any).metrics ?? {};
  return (m.like_count ?? 0) + (m.retweet_count ?? 0) * 3 + (m.reply_count ?? 0) * 2;
}

export function WireFeed({
  articles,
  voices,
  clips,
  drama = [],
  excludeFeaturedId,
}: {
  articles: WireArticle[];
  voices: VoiceCardData[];
  clips: Clip[];
  drama?: DramaCardData[];
  excludeFeaturedId?: number;
}) {
  // Content-type chips are ADDITIVE: an empty set means "All"; selecting
  // chips unions their item types. Date/search narrowing happens upstream
  // in News.tsx (articles only) and is intentionally independent of this.
  const [selectedTypes, setSelectedTypes] = useState<Set<WireContentType>>(new Set());
  const [sort, setSort] = useState<WireSort>("newest");
  const [activeClip, setActiveClip] = useState<Clip | null>(null);

  const items = useMemo<WireItem[]>(() => {
    const out: WireItem[] = [];

    for (const a of articles) {
      if (excludeFeaturedId && a.id === excludeFeaturedId) continue;
      const ts = articleTimestamp(a);
      out.push({ kind: "article", ts, engagement: a.viewCount ?? 0, data: a });
    }

    for (const v of voices) {
      const ts = v.createdAt ? new Date(v.createdAt).getTime() : Date.now();
      out.push({ kind: "voice", ts, engagement: voiceEngagement(v), data: v });
    }

    // Clips interleave; we treat their publishedAt as "now" if not set so they
    // sit alongside fresh content. Real ordering will use clip.publishedAt
    // once we add it to the seed data.
    for (const c of clips) {
      out.push({ kind: "clip", ts: Date.now() - 3600 * 1000, engagement: 0, data: c });
    }

    // Drama — real cards from the daily news pipeline (drama.getCurrent).
    // Drama is a Wire-only surface; there is no homepage drama strip.
    for (const d of drama) {
      const ts = d.publishedAt
        ? new Date(d.publishedAt).getTime()
        : d.computedAt
          ? new Date(d.computedAt).getTime()
          : Date.now();
      // Lower rank = hotter story; map to a high engagement so "Trending"
      // surfaces the top-ranked drama.
      out.push({ kind: "drama", ts, engagement: 1000 - (d.rank ?? 0), data: d });
    }

    for (const p of POLLS) {
      const ts = new Date(p.publishedAt).getTime();
      const engagement = p.options.reduce((s, o) => s + o.voteCount, 0);
      out.push({ kind: "poll", ts, engagement, data: p });
    }

    for (const a of AMA_CARDS) {
      const ts = new Date(a.scheduledAt).getTime();
      out.push({ kind: "ama", ts, engagement: 50, data: a });
    }

    return out;
  }, [articles, voices, clips, drama, excludeFeaturedId]);

  const filtered = useMemo(() => {
    // Empty selection == "All". Otherwise show the UNION of every selected
    // content type (additive/OR), never the intersection.
    if (selectedTypes.size === 0) return items;
    return items.filter((x) => selectedTypes.has(KIND_TO_CHIP[x.kind]));
  }, [items, selectedTypes]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    if (sort === "trending") {
      arr.sort((a, b) => b.engagement - a.engagement);
    } else {
      arr.sort((a, b) => b.ts - a.ts);
    }
    return arr;
  }, [filtered, sort]);

  return (
    <section>
      <div className="flex flex-col gap-3 mb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {CHIPS.map((chip) => {
            const Icon = chip.icon;
            const active =
              chip.id === "all"
                ? selectedTypes.size === 0
                : selectedTypes.has(chip.id as WireContentType);
            const toggle = () => {
              if (chip.id === "all") {
                setSelectedTypes(new Set());
                return;
              }
              setSelectedTypes((prev) => {
                const next = new Set(prev);
                const id = chip.id as WireContentType;
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            };
            return (
              <button
                key={chip.id}
                onClick={toggle}
                className={`flex items-center gap-1.5 border-2 border-black px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
                  active
                    ? "bg-black text-white"
                    : "bg-white text-black hover:bg-gray-100"
                }`}
              >
                {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                {chip.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSort("newest")}
            className={`flex items-center gap-1 border-2 border-black px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${
              sort === "newest" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Newest
          </button>
          <button
            onClick={() => setSort("trending")}
            className={`flex items-center gap-1 border-2 border-black px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${
              sort === "trending" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Trending
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="border-2 border-black bg-white p-10 text-center">
          <p className="font-mono text-sm text-gray-600 uppercase tracking-wider">
            Nothing here yet for this filter
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sorted.map((item) => (
            <WireItemRenderer
              key={`${item.kind}-${itemKey(item)}`}
              item={item}
              onClipClick={setActiveClip}
            />
          ))}
        </div>
      )}

      {activeClip && (
        <ClipPlayerModal
          clip={activeClip}
          playlist={sorted.filter((i) => i.kind === "clip").map((i) => (i as Extract<WireItem, { kind: "clip" }>).data)}
          onClose={() => setActiveClip(null)}
        />
      )}
    </section>
  );
}

function itemKey(item: WireItem): string | number {
  switch (item.kind) {
    case "article":
      return item.data.id;
    case "voice":
      return `${item.data.handle}-${item.data.createdAt ?? ""}`;
    case "clip":
      return item.data.slug;
    case "poll":
      return item.data.id;
    case "ama":
      return item.data.id;
    case "drama":
      return item.data.id;
  }
}

function WireItemRenderer({
  item,
  onClipClick,
}: {
  item: WireItem;
  onClipClick: (clip: Clip) => void;
}) {
  switch (item.kind) {
    case "article":
      return <ArticleRow article={item.data} />;
    case "voice":
      return <VoiceCard voice={item.data} />;
    case "clip":
      return (
        <button
          type="button"
          onClick={() => onClipClick(item.data)}
          className="block w-full text-left border-2 border-black bg-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] overflow-hidden hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] transition-transform"
          aria-label={`Play clip: ${item.data.title}`}
        >
          <ClipCard clip={item.data} aspect="16:9" />
        </button>
      );
    case "poll":
      return <PollCard poll={item.data} />;
    case "ama":
      return <AMACard ama={item.data} />;
    case "drama":
      return <DramaRow drama={item.data} />;
  }
}

function DramaRow({ drama }: { drama: DramaCardData }) {
  const ageLabel = drama.publishedAt ? formatAge(new Date(drama.publishedAt)) : null;
  return (
    <a
      href={drama.sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group block border-2 border-black bg-white p-5 shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] transition"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-orange-600">
          <Flame className="h-3.5 w-3.5" /> Drama
        </span>
        <div className="flex items-center gap-2">
          {drama.sourceName && (
            <span className="truncate text-[10px] font-mono uppercase tracking-wider text-gray-500">
              {drama.sourceName}
            </span>
          )}
          {ageLabel && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
              {ageLabel}
            </span>
          )}
        </div>
      </div>
      <h3 className="mb-2 text-lg font-bold leading-snug group-hover:text-orange-600 transition-colors">
        {drama.headline}
      </h3>
      <p className="mb-3 line-clamp-3 text-sm leading-relaxed text-gray-700">
        {drama.summary}
      </p>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-gray-500 group-hover:text-orange-600">
        Read <ExternalLink className="h-3 w-3" />
      </span>
    </a>
  );
}

function ArticleRow({ article }: { article: WireArticle }) {
  const when = article.publishedAt ?? article.createdAt;
  const ageLabel = when ? formatAge(new Date(when)) : null;
  return (
    <Link
      href={`/news/${article.slug}`}
      className="group block border-2 border-black bg-white shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:shadow-[6px_6px_0_0_rgba(0,0,0,1)] transition"
    >
      {article.image ? (
        <div className="aspect-[16/9] overflow-hidden border-b-2 border-black bg-gray-100">
          <img
            src={imgResized(posterFor(article.image), 800)}
            alt={article.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
            onError={(e) => { const el = e.currentTarget.parentElement; if (el) el.style.display = 'none'; }}
          />
        </div>
      ) : null}
      <div className="p-5">
        <div className="flex items-center gap-2 mb-2">
          {article.category && (
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#00D26A]">
              {article.category}
            </span>
          )}
          {ageLabel && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
              {ageLabel}
            </span>
          )}
        </div>
        <h3 className="text-lg font-bold leading-snug mb-2 group-hover:underline">
          {article.title}
        </h3>
        {article.excerpt && (
          <p className="text-sm leading-relaxed text-gray-700 line-clamp-3">
            {article.excerpt}
          </p>
        )}
      </div>
    </Link>
  );
}

function formatAge(d: Date): string {
  const diff = Date.now() - d.getTime();
  const hours = Math.floor(diff / (60 * 60 * 1000));
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

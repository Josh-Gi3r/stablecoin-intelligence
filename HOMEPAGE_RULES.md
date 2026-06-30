# Stablecoin Intelligence Homepage — Permanent Design Rules

This document records non-negotiable rules for the homepage layout. These rules must be checked before any edit to `client/src/pages/Home.tsx` or `NewsCard`. Verified against git history.

---

## Rule 1: Featured Article Card — Exact Original Implementation (DO NOT CHANGE)

**Location:** `NewsCard` component (top of `Home.tsx`) — the `featured` prop variant.

**What the original design does:** The card has a fixed height determined by the grid (`h-full flex flex-col`). The excerpt container uses `flex-1 min-h-0` to fill all remaining vertical space after the image and title. The full article text (`cleanArticleContent(article.content)`) is placed inside with `absolute inset-0 overflow-hidden` so it fills the container and clips at the boundary. A white gradient fade (`bg-gradient-to-t from-white to-transparent`) at the bottom signals to the reader that there is more content. This is intentional editorial design — not a bug.

**Correct implementation — verified from git commit f2822da:**
```tsx
{featured && excerpt && (
  <div className="flex-1 min-h-0 overflow-hidden relative mb-5">
    <p className="text-base text-gray-600 leading-relaxed absolute inset-0 overflow-hidden">{excerpt}</p>
    <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white to-transparent pointer-events-none" />
  </div>
)}
```

**Excerpt source — always use `getFeatured` + `cleanArticleContent`:**

The `getArticlesSummary()` query (used by `getList`) deliberately strips the `content` field to reduce payload size (~80KB vs 773KB). This means `article.content` from `getList` is always `null`. To get the full content for the featured card, a **separate** `trpc.articles.getFeatured.useQuery()` call is made in `Home.tsx`.

```tsx
// In Home.tsx component body:
const { data: featuredArticleData } = trpc.articles.getFeatured.useQuery();

// In the featured card render:
const fullContent = featuredArticleData?.id === article.id
  ? (featuredArticleData.content ? cleanArticleContent(featuredArticleData.content) : article.excerpt)
  : article.excerpt;
```

The `cleanArticleContent()` utility (imported from `@/lib/articleUtils`) strips all markdown metadata (headings, bold dates, blockquotes, tables, list markers, links) from the full article content so only clean prose is rendered.

**DO NOT** use `article.content` from the `getList` query — it will always be `null` and the card will fall back to the short `article.excerpt` (3 lines), leaving a large white gap below.

**Forbidden patterns — these have been tried and reverted multiple times:**
- Removing `flex-1 min-h-0` from the excerpt container — causes the card to shrink to the title only
- Removing `absolute inset-0 overflow-hidden` from the `<p>` — causes the card to grow infinitely tall
- Removing the gradient div — the gradient is intentional; it signals more content
- Adding `line-clamp-3` to the featured title — clips the headline
- Replacing the excerpt with a short `article.excerpt` field — the card will have a white gap at the bottom
- Wrapping in a plain `<div className="mb-5">` with no `flex-1` — breaks the card height

---

## Rule 2: Latest News Icon Squares — White SVG Icons Only

**Location:** Section B, Latest News list (`latestNewsList.map(...)` in `Home.tsx`).

**Rule:** Each news item shows a 56×56px black square (`w-14 h-14 bg-black flex items-center justify-center flex-shrink-0`) with a white SVG icon. The icon is chosen based on `article.category`. Emoji are **forbidden** — they render differently across operating systems and cannot be made white.

**Icon mapping:**
| Category keyword | Icon component |
|---|---|
| `market` | `TrendingUp` |
| `regulatory` / `regulation` | `Scale` |
| `product` / `launch` | `Rocket` |
| `corporate` | `Building2` |
| `digital` / `asset` | `Gem` |
| `analysis` | `Search` |
| `defi` | `Link` |
| default | `Newspaper` |

All icons use `className="w-6 h-6 text-white"` with `fill="none"` and `stroke="currentColor"`.

---

## Rule 3: News Ticker — Fixed Position Below Header

**Location:** `StablecoinTicker` component, rendered immediately after `<Header />` in `Home.tsx`.

**Rule:** The ticker is `fixed top-[53px]` (53px = header height). The hero section must use `pt-[105px] md:pt-[145px]` to account for the header (53px) + ticker (32px) + breathing room. Do not reduce this padding or the hero content will slide under the fixed ticker.

---

## Rule 4: Section Padding Consistency

All homepage sections use `py-16 px-4 sm:px-6` with `border-t border-gray-200`. Do not use `px-6` alone (no responsive variant) or `py-20` — these were the old inconsistent values.

---

## Rule 5: Popular Articles Cards — Match News Page Recommended Section Exactly

**Location:** Section C, Popular Articles grid (`popularArticles.map(...)` in `Home.tsx`).

**Rule:** The Popular Articles cards must use the **exact same card structure** as the News page `Recommended` section (`News.tsx` lines ~478-504).

**Correct structure (verified from News.tsx):**
```tsx
<div className="group bg-white rounded-none overflow-hidden transition-all hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] hover:-translate-x-[3px] hover:-translate-y-[3px] cursor-pointer">
  {article.image && (
    <div className="image-container relative aspect-[16/9] overflow-hidden">
      <img src={article.image} alt={article.title}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
    </div>
  )}
  <div className="p-3">
    <Badge className="mb-2 bg-black/5 text-black rounded-none text-[10px] px-2 py-0.5">{article.category}</Badge>
    <h4 className="text-sm font-bold leading-tight line-clamp-2 group-hover:text-[#00D26A] transition-colors mb-2">{article.title}</h4>
    <div className="flex items-center gap-1 text-xs text-black/50"><Clock className="h-3 w-3" /><span>{date}</span></div>
  </div>
</div>
```

**Forbidden patterns — do not reintroduce:**
- `object-contain` — creates black letterbox bars
- `object-top` — crops the bottom of images
- Fixed pixel height on image container — breaks proportions on different screen widths
- Black background on image container

**Why:** The article images are editorial compositions. `aspect-[16/9]` with `object-cover` matches the image's natural proportions, so the crop is minimal and the image reads as complete.

---

## Rule 6: Split Section Grid Breakpoints

Sections A and B use `md:grid-cols-2` (split starts at 768px). Do not change to `lg:grid-cols-2` — that delays the split to 1024px and leaves tablets in a single-column layout unnecessarily.

---

*Last updated: March 10, 2026 — Rules verified against git history*

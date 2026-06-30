/**
 * STATIC ARTICLES
 * ---------------
 * No database needed. To add a new article, copy the template below and fill in the fields.
 *
 * FIELDS:
 *   id          – unique number (increment from last)
 *   title       – article headline
 *   slug        – URL-safe identifier, e.g. "my-article-title" (must be unique)
 *   content     – full article body (markdown supported)
 *   excerpt     – short summary shown in listings (1-2 sentences)
 *   category    – e.g. "Stablecoins", "DeFi", "Regulation", "Markets"
 *   author      – author display name
 *   publishedAt – ISO date string or null for draft
 *   featured    – 1 to feature on homepage, 0 otherwise
 *   status      – "published" | "draft" | "archived"
 *   image       – URL to cover image, or null
 *   source      – original source name, or null
 *   readTime    – e.g. "4 min read", or null
 *   layout      – "vertical" (default) | "horizontal"
 */

export type StaticArticle = {
  id: number;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  category: string;
  author: string;
  publishedAt: Date | null;
  featured: number;
  status: "published" | "draft" | "archived";
  image: string | null;
  source: string | null;
  readTime: string | null;
  layout: "vertical" | "horizontal";
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: Date;
  updatedAt: Date;
};

// ─── ADD ARTICLES BELOW ────────────────────────────────────────────────────────

export const staticArticles: StaticArticle[] = [
  // TEMPLATE – copy, fill in, and remove this comment block:
  // {
  //   id: 1,
  //   title: "Your Article Title Here",
  //   slug: "your-article-title-here",
  //   content: `Your full article content goes here. Markdown is supported.`,
  //   excerpt: "One or two sentence summary shown in article listings.",
  //   category: "Stablecoins",
  //   author: "Stablecoin Intelligence Team",
  //   publishedAt: new Date("2026-02-18"),
  //   featured: 0,
  //   status: "published",
  //   image: null,
  //   source: null,
  //   readTime: "3 min read",
  //   layout: "vertical",
  //   viewCount: 0,
  //   likeCount: 0,
  //   commentCount: 0,
  //   createdAt: new Date("2026-02-18"),
  //   updatedAt: new Date("2026-02-18"),
  // },
];

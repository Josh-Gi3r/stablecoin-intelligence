/**
 * Article hero media helpers.
 *
 * An article's `image` field is normally a picture URL (.png/.jpg/.webp), but it
 * can also point at a self-contained HTML animation (e.g. /embeds/article-hero.html)
 * — a live, framed "video-like" hero with no binary asset to host.
 *
 * - The full article hero renders the .html in an <iframe> (see ArticleDetail).
 * - Everywhere a small thumbnail/card is shown, we must NOT load the .html in an
 *   <img> (it would 404 the image). Use `posterFor()` to swap to a static poster
 *   sibling (same path, .png) so cards stay fast and never show a broken image.
 */

const DEFAULT_POSTER = "/news/placeholder.png";

/** True when the article media is an HTML embed rather than a picture. */
export function isHtmlEmbed(url?: string | null): boolean {
  return !!url && /\.html(\?.*)?$/i.test(url.trim());
}

/**
 * Card/thumbnail src. For an HTML embed, return its `.png` poster sibling
 * (a static repo asset shipped alongside the .html); for a normal image,
 * return it unchanged. Falls back to the default placeholder when absent.
 */
export function posterFor(url?: string | null, fallback: string = DEFAULT_POSTER): string {
  if (!url) return fallback;
  if (isHtmlEmbed(url)) return url.replace(/\.html(\?.*)?$/i, ".png");
  return url;
}

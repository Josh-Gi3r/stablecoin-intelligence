/**
 * Resized-image helpers. Stablecoin Intelligence article images are full-resolution on R2; the
 * server `/img` route (server/_core/imageProxy.ts) serves a WebP scaled to the
 * display width. These build the `src` + `srcSet`. Local / relative / data
 * URLs (and non-http) are left untouched — only remote CDN images are proxied.
 */
const REMOTE = /^https?:\/\//i;

/** A single resized URL at `width` (or the original if not a remote image). */
export function imgResized(
  url: string | null | undefined,
  width = 640,
): string | undefined {
  if (!url) return undefined;
  if (!REMOTE.test(url)) return url;
  return `/img?src=${encodeURIComponent(url)}&w=${width}`;
}

/** A responsive srcSet across common widths (undefined for non-remote URLs). */
export function imgSrcSet(
  url: string | null | undefined,
  widths: number[] = [320, 640, 960, 1280],
): string | undefined {
  if (!url || !REMOTE.test(url)) return undefined;
  return widths
    .map((w) => `/img?src=${encodeURIComponent(url)}&w=${w} ${w}w`)
    .join(", ");
}

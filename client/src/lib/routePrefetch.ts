/**
 * Route-chunk prefetching. Every page is a lazy() split (see App.tsx), so the
 * FIRST navigation to a page waits on its JS chunk downloading — and with the
 * origin in Singapore that cold fetch is the 2-3s "hang before the skeleton"
 * users feel when clicking around. We can't make the download itself fast from
 * the client (that's edge-caching / Tiered Cache, infra), but we CAN start it
 * earlier so it's done — or nearly done — by the time the click lands:
 *
 *   • on idle  → warm the highest-traffic chunks proactively (warmCommonRoutes)
 *   • on hover → warm the exact chunk the user is about to click (prefetchRoute)
 *
 * The import specifiers resolve to the same modules as App.tsx's lazy() calls,
 * so Vite dedupes them to the SAME chunk — prefetching and the real navigation
 * share one download.
 */

// nav href (first path segment) → its lazy route chunk
const ROUTE_IMPORTS: Record<string, () => Promise<unknown>> = {
  "/stablecoins": () => import("@/pages/Stablecoins"),
  "/market": () => import("@/pages/Market"),
  "/flow":   () => import("@/pages/Flow"),
  "/developers": () => import("@/pages/Developers"),
  "/safety": () => import("@/pages/Safety"),
  "/news": () => import("@/pages/News"),
  "/knowledge": () => import("@/pages/KnowledgeCenter"),
  "/fx-directory": () => import("@/pages/FxDirectory"),
  "/chains": () => import("@/pages/Chains"),
  "/currencies": () => import("@/pages/Currencies"),
  "/yield": () => import("@/pages/Yield"),
  "/backing": () => import("@/pages/Backing"),
  "/ramps": () => import("@/pages/Ramps"),
};

const warmed = new Set<string>();

/**
 * Prefetch a route's JS chunk (idempotent, safe to call repeatedly). Wire to
 * onMouseEnter / onFocus of nav links so the chunk is downloading before the
 * click. Matches on the first path segment, so "/chains/ethereum" warms the
 * "/chains" entry.
 */
export function prefetchRoute(href: string | undefined | null): void {
  if (!href) return;
  const key = href === "/" ? "/" : "/" + href.split("/")[1];
  if (warmed.has(key)) return;
  const imp = ROUTE_IMPORTS[key];
  if (!imp) return;
  warmed.add(key);
  // If the prefetch fails (offline, chunk 404 mid-deploy) let a later attempt retry.
  imp().catch(() => warmed.delete(key));
}

/** Warm the highest-traffic chunks proactively. Call once, idle-gated. */
export function warmCommonRoutes(): void {
  ["/stablecoins", "/news", "/knowledge", "/safety", "/fx-directory"].forEach(prefetchRoute);
}

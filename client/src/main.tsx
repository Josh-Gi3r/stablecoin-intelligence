import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from '@shared/const';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { persistQueryClient } from "@tanstack/query-persist-client-core";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { getLoginUrl } from "./const";
import { installViewTransitions } from "./lib/viewTransitions";
import { AuthProvider } from "./lib/auth-context";
import "./index.css";

installViewTransitions();

// Activate the deferred Google Font. index.html ships the stylesheet as
// media="print" (off the critical path) with NO inline onload handler, so the
// server can enforce a strict CSP (no script-src 'unsafe-inline'). We flip it to
// media="all" here, once bundled JS runs.
document.getElementById("gfont")?.setAttribute("media", "all");

// Analytics (umami) — injected from bundled JS rather than an inline <script> in
// index.html, again so the CSP can stay strict. Only injects when the endpoint
// env is actually configured at build time. NOTE: if you enable analytics, add
// the umami host to the server CSP's script-src/connect-src in server/_core/index.ts.
{
  const ep = import.meta.env.VITE_ANALYTICS_ENDPOINT as string | undefined;
  const wid = import.meta.env.VITE_ANALYTICS_WEBSITE_ID as string | undefined;
  if (ep && ep.charAt(0) !== "%") {
    const s = document.createElement("script");
    s.defer = true;
    s.src = ep.replace(/\/$/, "") + "/umami";
    if (wid && wid.charAt(0) !== "%") s.setAttribute("data-website-id", wid);
    document.head.appendChild(s);
  }
}

// Soft-reload once on chunk load failures (typically: user has stale HTML
// pointing at chunks that no longer exist after a deploy).
const CHUNK_RELOAD_FLAG = "stablecoinintel:chunk-reloaded";
const isChunkLoadError = (msg: string | undefined) =>
  !!msg && (
    msg.includes("Loading chunk") ||
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("ChunkLoadError") ||
    msg.includes("Importing a module script failed")
  );
const tryChunkReload = (msg: string | undefined) => {
  if (!isChunkLoadError(msg)) return;
  if (sessionStorage.getItem(CHUNK_RELOAD_FLAG)) return;
  sessionStorage.setItem(CHUNK_RELOAD_FLAG, "1");
  window.location.reload();
};
window.addEventListener("error", (e) => tryChunkReload(e.message));
window.addEventListener("unhandledrejection", (e) =>
  tryChunkReload((e.reason && (e.reason.message || String(e.reason))) || undefined)
);

// Cache version — bump this string whenever the data shape changes to force a cache bust
const CACHE_VERSION = "stablecoinintel-v3"; // bumped after batch27 insert to bust stale featured articles

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for 60s — halves background refetch churn on
      // navigation while keeping featured articles near-fresh. (Heavy market-data
      // queries get a longer per-query staleTime in the Stablecoins page.)
      staleTime: 60 * 1000,
      // Keep unused data in memory for 30 minutes so navigating back doesn't re-fetch
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

// Persist the React Query cache to localStorage so data survives page refreshes.
// On next load, cached data is hydrated instantly — the user sees content immediately.
// Queries older than staleTime are silently re-fetched in the background (stale-while-revalidate).
const localStoragePersister = createSyncStoragePersister({
  storage: window.localStorage,
  key: CACHE_VERSION,
  throttleTime: 1000, // Throttle writes to localStorage to at most once per second
});

persistQueryClient({
  queryClient,
  persister: localStoragePersister,
  maxAge: 24 * 60 * 60 * 1000, // Discard localStorage data older than 24 hours
  dehydrateOptions: {
    shouldDehydrateQuery: (query) => {
      // Only persist stablecoin and content data — skip auth queries.
      // tRPC React Query keys are nested: [["stablecoins","marketData"], {type:"query",...}]
      // so we must flatten before checking for string parts.
      if (query.state.status !== 'success') return false;
      const persistPrefixes = ['stablecoins', 'articles', 'glossary', 'learn', 'drama', 'indices', 'marketContext'];
      return (query.queryKey as unknown[]).flat(2).some(
        part => typeof part === 'string' && persistPrefixes.some(p => part.startsWith(p))
      );
    },
  },
});

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  window.location.href = getLoginUrl();
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      // Inject Privy ID token if present so server can resolve ctx.privyUser.
      headers() {
        if (typeof window === 'undefined') return {};
        const token = (window as any).__stablecoinintelAuthToken as string | undefined;
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
      fetch(input, init) {
        return globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
      },
    }),
  ],
});

// AuthProvider supplies auth state from an eager context and lazy-loads the
// Privy SDK (the ~1.1MB wallet chunk) only when auth is actually needed — so
// anonymous visitors never download it. See lib/auth-context.tsx.
function Root() {
  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </trpc.Provider>
  );
}

createRoot(document.getElementById("root")!).render(<Root />);

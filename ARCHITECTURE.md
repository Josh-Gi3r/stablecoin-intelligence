# Stablecoin Intelligence — Architecture Overview

Open-source, brand-neutral stablecoin intelligence platform. Live market data on 500+
stablecoins with safety grading, editorial news/research, an issuer + FX-company
directory, and a Southeast-Asia / emerging-market corridor lens. Also serves a public
REST API and an MCP server for developers and AI assistants.

---

## Stack

| Layer | Technology |
|---|---|
| Client | React 19, Vite, Wouter (routing), TanStack Query, tRPC client, Tailwind v4, Radix UI, Recharts |
| Server | Express 4, tRPC 11, `tsx` (dev) / esbuild ESM bundle (prod) |
| Database | PostgreSQL + Drizzle ORM 0.45 (`drizzle/schema.ts`) |
| Auth | Privy (`@privy-io/react-auth`) — end-user + admin. Legacy Manus OAuth (`server/_core/oauth.ts`) being retired |
| Storage | Cloudflare R2 via AWS S3 SDK (`server/storage.ts`) |
| Host | Single-region container deploy (Docker; see `Dockerfile` / `docker-compose.yml`) |
| Build | `pnpm build` = `postinstall.sh` + `vite build` + esbuild(server); `pnpm start` = `node dist/bootstrap.js` |

**This is NOT Next.js.** No ISR / RSC / App Router. Translate any Next.js patterns
to Vite + Express before applying them.

---

## Repository Layout

```
client/src/
  pages/          Routed page components (directory, detail, market lenses, news,
                  knowledge centre, FX directory, dollar map, admin)
  components/     Shared UI (home/, stablecoin/, articles/, content/, ui/)
  lib/            Utilities: tRPC client, SEO, formatting, auth/Privy, filters, watchlist
  hooks/          useMobile, usePersistFn, gesture + scroll hooks
  contexts/       ThemeContext

server/
  _core/          Express app, tRPC context, auth (Privy + legacy OAuth), scheduler,
                  storage proxy, OG-image + safety-badge + image-proxy renderers
  routers.ts      tRPC root router (auth, waitlist, submissions, articles, glossary,
                  learn, databank, research, swap/send, indices, drama, corridors, etc.)
  routers/
    stablecoins.ts  Full stablecoin tRPC router (canonical-merge enforced here)
  api/            Public REST API (v1.ts) + MCP server (mcp.ts)
  db.ts           Drizzle query helpers + in-memory caches
  bootstrap.ts    Production entry point (fails fast on missing POSTGRES_URL)
  storage.ts      R2 storage helpers (storagePut / storageGet)
  services/       Data fetchers + logic: CoinGecko, DeFiLlama, safety, classifier,
                  catalogue-sync, fx-corridor, indices, news-drama, movers, reserves/*
  static-data/    Fallback data served when the DB is unreachable

drizzle/
  schema.ts       Table definitions (users, userWatchlists, pageSnapshots, articles +
                  likes/bookmarks/comments, glossaryTerms, knowledgeArticles,
                  publicStablecoins, stablecoin/companySubmissions, coinEvents,
                  userAlerts, stablecoinPriceHistory, waitlist, newsletterSubscribers,
                  + one deprecated legacy stats table)

shared/           Code shared by client + server (types, constants, safety-score,
                  canonical-merge, status/dormancy/backing/yield helpers, seed JSON)
scripts/          One-shot data scripts + post-build verification checks
```

---

## Request Flow

```
Browser → tRPC call → createExpressMiddleware → createContext (auth resolve)
  → appRouter procedure → service layer → db.ts → Drizzle → PostgreSQL
  → response back through tRPC → TanStack Query cache → React component
```

Static assets (JS bundle, CSS) are served by Vite (dev) or Express static (prod).

---

## Auth

Two parallel admin paths (either is sufficient):

1. **Privy** (primary): client sends `Authorization: Bearer <privy-jwt>`. The server
   verifies the JWT against `PRIVY_JWKS_ENDPOINT`, resolves admin status via
   `ADMIN_PRIVY_ALLOWLIST` in `server/_core/privyAdmin.ts`. Results cached 5 min.
   Wired in `adminProcedure` (`server/_core/trpc.ts`) and `requireAdminHttp`
   (`server/_core/adminHttp.ts`).

2. **Legacy Manus OAuth** (fallback, being retired): session cookie set by
   `/api/oauth/callback` gives `ctx.user.role === 'admin'`. Requires
   `VITE_OAUTH_PORTAL_URL` and `VITE_APP_ID`.

End-user auth (watchlist, polls) uses Privy directly — `@privy-io/react-auth` on
the client, `verifyPrivyToken` on the server.

All `/api/admin/*` Express routes are gated by `requireAdminHttp`. All
`articles.create/update/delete`, `glossary.create`, and stablecoin admin mutations
use `adminProcedure` (tRPC middleware). Fail-closed on misconfiguration.

---

## Storage (Cloudflare R2)

Media files (article images, generated assets) are stored in Cloudflare R2 via the
AWS S3 SDK (`@aws-sdk/client-s3`). The public read URL is served from `CDN_BASE_URL`;
writes go through the R2 API using `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`.

`server/storage.ts` exports `storagePut(key, data, contentType)` and
`storageGet(key)` — callers are unchanged from the former Manus Forge storage proxy.

---

## The Canonical-Merge Invariant

**Non-negotiable — read [`CLAUDE.md`](./CLAUDE.md) before touching stablecoin data.**

`publicStablecoins` has one row per on-chain deployment. CoinGecko/DeFiLlama list
every chain + bridge variant separately, each carrying the full parent market cap.
Without collapsing, USDT alone inflates the count and total mcap by 4x.

Every user-facing read MUST go through:
- Lists/counts/totals → `getMergedCatalogue()` (`collapseToCanonical()`) in
  `server/routers/stablecoins.ts`
- Single-coin detail pages → fetch all same-ticker rows + `mergeAssetRows()`

Never add raw `db.select().from(publicStablecoins)` paths to the client.

---

## Data Pipeline

The scheduler (`server/_core/scheduler.ts`, started at server boot) runs idempotent sweeps:

| Sweep | Frequency | Notes |
|---|---|---|
| `scrubLegacyStablecoinJunk` | boot +5s | Nulls legacy junk fields |
| `loadSeedStablecoins` | boot +7s | Full upsert from `shared/seed/stablecoins-seed.json`; gated by `SEED_AUTOLOAD=1` |
| `cleanupExcludedStablecoins` | boot +20s | Retires `accept:false` / denylist rows |
| `reactivateStablecoins` | boot +22s | Restores rows that pass current inclusion policy |
| `dedupeStablecoins` | boot +25s | Collapses duplicate deployment rows |
| Catalogue sync (CoinGecko + DeFiLlama) | boot +120s, then every 12h | Classifier-gated insert/retire |
| Fast market sync (prices/mcap/sparklines) | every 15 min | Always-on |
| Slow sync (logos/chains/contracts) | every 7 days | Fills missing fields only |

**Override/deprecation/dedupe changes self-apply on redeploy.**
**Seed-field edits and new rows require `SEED_AUTOLOAD=1` in Railway Variables.**

---

## Data Out — APIs & embeds

The same canonical-merged data is exposed for external consumers (all read-only):

- **Public REST API** — `/api/v1/*` (`server/api/v1.ts`): list/detail/safety/stats,
  plus breakdowns by currency and chain. CORS-open, no auth, rate-limited.
- **MCP server** — `/api/mcp` (`server/api/mcp.ts`): JSON-RPC tools for AI assistants
  (`list_stablecoins`, `get_stablecoin`, `get_safety_grade`, `compare_stablecoins`,
  `get_market_stats`).
- **Embeds & social** — `/embed/safety/:ticker` (SVG safety badge), `/og/*` (Open
  Graph card images), `/img` (on-the-fly image resize/proxy), `/sitemap.xml`,
  `/llms.txt`.

---

## For Depth

- [`docs/REFERENCE.md`](docs/REFERENCE.md) — full technical reference (every router,
  procedure, service, shared lib, page, table, env var, and script)
- [`docs/FEATURES.md`](docs/FEATURES.md) — plain-English feature inventory
- [`.env.example`](.env.example) — all environment variables with descriptions

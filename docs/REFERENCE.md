# Stablecoin Intelligence — Technical Reference

Complete reference for the API surface, services, shared libraries, client, data
model, environment variables, and scripts. Brand-neutral; accurate to the code.

**Stack:** React 19 + Vite + Wouter + TanStack Query + tRPC 11 client (frontend) ·
Express 4 + tRPC 11 + Drizzle ORM 0.45 + PostgreSQL (backend).

**API surface at a glance:** 23 tRPC routers · ~80 tRPC procedures · a public REST
API (`/api/v1`, 6 endpoints) · an MCP server (`/api/mcp`, 5 tools) · plus Express
routes for sitemap, OG images, an embeddable safety badge, and an image proxy.

---

## 1. tRPC API

Root router: `server/routers.ts` (`appRouter`). The stablecoins namespace lives in
`server/routers/stablecoins.ts`. The `system` namespace lives in
`server/_core/systemRouter.ts`.

Procedure access levels:
- **public** — `publicProcedure`, no auth.
- **admin** — `adminProcedure`, requires a Privy identity in `ADMIN_PRIVY_ALLOWLIST`
  or the legacy Manus OAuth admin role (fail-closed). Some admin jobs instead take a
  static `token` argument checked against `ADMIN_TOKEN` (`assertAdminToken`).

### `system` (`server/_core/systemRouter.ts`)

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `health` | query | `{ timestamp }` | `{ ok, buildTime, version, node, platform, runtime }` | Liveness + build/runtime info. |
| `notifyOwner` | mutation (admin) | `{ title, content }` | `{ success }` | Send an owner notification. |

### `auth`

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `me` | query | — | `User \| null` | Current user; synthesises an admin identity for allowlisted Privy admins. |
| `logout` | mutation | — | `{ success }` | Clears the session cookie. |

### `waitlist`

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `register` | mutation | `{ email, name, stablecoinChoice?, telegram?, pageSource }` | `{ success }` | Early-access waitlist signup. `pageSource` is an enum of origin pages. |

### `submissions`

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `submitStablecoin` | mutation | ticker, name, website + optional issuer/backing/peg/chains/contracts/socials/description/submitter | insert result | Public "Add your stablecoin" form; lands `status='pending'`; captures submitter IP. |
| `submitCompany` | mutation | name, website, section + optional category/tagline/stage/funding/chains/currencies/investors/socials/submitter | insert result | Public "Add your company" form for the FX directory; `status='pending'`. |

### `voices`, `indices`, `drama`, `corridors`, `marketContext`, `riskFeeds`, `movers`, `issuanceFlow`

All read from snapshot-cached background data (the scheduler keeps them warm). Each
fails soft (returns empty/null on error).

| Procedure | Type | Returns | Purpose |
|---|---|---|---|
| `voices.getTop` | query | `VoicePost[]` | Curated X/Twitter "Top Voices" strip (snapshot, 30-min refresh; curated fallback). |
| `indices.getAll` | query | `IndexValue[] \| null` | The four headline indices: Peg Health (PHI), Stablecoin Fear & Greed, Corridor Stress, EM Liquidity. |
| `drama.getCurrent` | query | `{ cards, computedAt, count }` | Up to 3 daily "drama" news cards (refreshed 02:00 UTC). |
| `corridors.getAll` | query | `CorridorRecord[]` | FX corridor records powering the Dollar Map (15-min snapshot). |
| `marketContext.getAll` | query | `{ fearGreed, global, defiTvl, ethGas }` | Crypto Fear & Greed, BTC/ETH dominance + total mcap, DeFi TVL, ETH gas. |
| `riskFeeds.getAll` | query | `{ hacks, reddit }` | DeFi hacks feed (DefiLlama) + Reddit panic signal. |
| `movers.getAll` | query | `MoversReport \| null` | 7-day biggest mcap movers + new launches (from daily mcap snapshots). |
| `issuanceFlow.getAll` | query | `IssuanceFlow \| null` | Net 24h mint/burn per top fiat-backed stablecoin (DefiLlama circulating delta). |

### `adminSeed` (data-ingest jobs, `token`-gated via `ADMIN_TOKEN`)

| Procedure | Type | Input | Purpose |
|---|---|---|---|
| `load` | mutation | `{ token, dryRun? }` | Idempotent seed upsert from `shared/seed/stablecoins-seed.json` (516 coins). |
| `cleanupExcluded` | mutation | `{ token }` | Retires denylisted / pattern-excluded rows (flips `live=1`→`0`). |
| `refreshDrama` | mutation | `{ token }` | Forces a drama-cards refresh; returns NewsAPI diagnostics. |
| `dramaDiag` | query | `{ token }` | Read-only last-NewsAPI-fetch diagnostics. |
| `upstreamDryRun` | query | `{ token }` | Previews the upstream catalogue sync diff (writes nothing). |
| `upstreamSync` | mutation | `{ token, confirm:true }` | Runs the real upstream catalogue sync (insert + refresh, non-destructive). |

### `swap` / `send`

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `swap.getQuote` | query | `{ fromTicker, toTicker, fromAmount }` | `SwapQuote \| null` | Stablecoin→stablecoin quote from cached prices. |
| `send.validate` | query | `{ address }` | validation result | Validates a destination address. |
| `send.getQuote` | query | `{ ticker, amount, network='base' }` | quote | Send quote (amount + network fee estimate). |

### `articles`

| Procedure | Type | Input | Returns | Purpose |
|---|---|---|---|---|
| `getAll` | query | — | `Article[]` (full content) | Every published article — heavy payload, detail use only. |
| `getFeatured` | query | — | `Article \| null` | Single featured article **with** content (homepage card). |
| `getList` | query | — | `Article[]` (content stripped) | Slim list (≤150) for home/news; ~80 KB vs 773 KB. |
| `getBySlug` | query | `{ slug }` | `Article \| null` | One article by slug. |
| `create` | mutation (admin) | title, slug, content, excerpt, category + optional | result | Create article. |
| `update` | mutation (admin) | `{ id, ...optional fields }` | result | Update article. |
| `delete` | mutation (admin) | `{ id }` | result | Delete article. |
| `migrate` | mutation (admin) | `Article[]` | `{ results, total }` | One-time bulk import from static data. |

### `glossary` / `learn` / `databank` / `research` (Knowledge Centre)

| Procedure | Type | Input | Purpose |
|---|---|---|---|
| `glossary.getAll` | query | `{ category? }` | All glossary terms (optional category filter). |
| `glossary.getBySlug` | query | `{ slug }` | One glossary term. |
| `glossary.getRelated` | query | `{ slug }` | Related terms. |
| `glossary.create` | mutation (admin) | term/slug/category/definition/fullContent/relatedTerms? | Create term. |
| `learn.getAll` | query | — | All published learning guides. |
| `learn.getBySlug` | query | `{ slug }` | One learning guide. |
| `databank.getAll` | query | — | All published databank articles. |
| `databank.getBySlug` | query | `{ slug }` | One databank article (throws if missing). |
| `research.getAll` | query | — | All published research reports. |
| `research.getBySlug` | query | `{ slug }` | One research report (throws if missing). |

### `coinEvents` / `alerts`

| Procedure | Type | Input | Purpose |
|---|---|---|---|
| `coinEvents.getByTicker` | query | `{ ticker }` | Per-ticker regulatory/milestone timeline (DB, falls back to static seed). |
| `coinEvents.add` | mutation (admin) | ticker, eventDate, eventType, severity?, title, description?, sourceUrl? | Add a timeline event. |
| `alerts.set` | mutation | `{ email, ticker, thresholdBps }` | Create/update a peg-deviation email alert. |
| `alerts.delete` | mutation | `{ email, ticker }` | Remove a peg alert. |

### `stablecoins` (`server/routers/stablecoins.ts`)

The product's core. Every user-facing list/total reads through
`getMergedCatalogue()`, which collapses chain/bridge deployment rows into one
canonical row per asset (the **canonical-merge invariant**).

| Procedure | Type | Input | Purpose |
|---|---|---|---|
| `getAll` | query | continent?, blockchain?, search?, statuses?, includeDormant?(dep.) | Full canonical catalogue with `status` labels + headline stats. |
| `marketData` | query | + sortBy, sortOrder, page, limit | Paginated/sorted directory slice (same merged set). |
| `getCoinImages` | query | `{ coinIds }` | CoinGecko image URLs by id. |
| `updateAllImages` | mutation (admin) | — | Refresh all logos from CoinGecko. |
| `reservesLeaderboard` | query | `{ limit? }` | Coins ranked by reserve-transparency tier. |
| `safetyLeaderboard` | query | — | Top-rated coins + a "watch" list + grade distribution (hourly). |
| `safetyRanked` | query | — | Every rated coin, strongest-first (powers `/safety`). |
| `byChain` | query | — | Stablecoin landscape per chain (count + reachable mcap). |
| `chainDetail` | query | `{ chain }` | One chain's stablecoins + grade distribution. |
| `byCurrency` | query | — | Landscape by peg currency (exact counts + totals). |
| `currencyDetail` | query | `{ currency }` | One currency's stablecoins. |
| `byYield` | query | — | Yield landscape split hold-to-earn vs deposit-to-earn, tiered by risk. |
| `byBacking` | query | — | Landscape by backing model (fiat/crypto/etc.). |
| `backingDetail` | query | `{ type }` | One backing model's coins. |
| `getSafetyScore` | query | `{ ticker }` | A→D safety score + pillars for one coin. |
| `getReserves` | query | `{ ticker }` | Reserve-composition snapshot for one coin. |
| `getPriceHistory` | query | `{ ticker, days: 7\|30\|90\|365 }` | Historical price series. |
| `getSparklineBatch` | query | `{ tickers (≤80) }` | 7-day sparklines keyed by ticker. |
| `getTotalMcapSparkline` | query | `{ days 2–90 }` | Total-stablecoin-mcap daily series. |
| `getBitqueryData` | query | — | Top-10 holder concentration (gated on `BITQUERY_API_KEY`). |
| `watchlistMine` | query | — | Signed-in user's watchlist (Privy). |
| `watchlistToggle` | mutation | `{ coinId }` | Add/remove a coin from the watchlist. |
| `getByTicker` | query | `{ ticker }` | Detail by ticker/slug/id with full chain+contract merge. |
| `getBySlug` | query | `{ slug }` | Detail by ticker slug (live rows, merged). |
| `detail` | query | `{ ticker }` | Detail (merged); throws if not found. |
| `getPrices` | query | — | Lightweight price/sparkline list for the homepage ticker. |
| `getYields` | query | — | Flat ticker→APY map (merged client-side into the directory). |
| `getSparklines` | query | `{ coinGeckoIds }` | Sparklines by CoinGecko id (DB cache → live fallback). |
| `getDetails` | query | `{ coinId }` | CoinGecko platforms/links/description passthrough. |
| `getOverviewStats` | query | `{ region? }` | Headline count + mcap + volume + fiat/crypto split (canonical). |
| `history` | query | `{ coinGeckoId, days? }` | Stub (returns empty series). |
| `getArbitrageOpportunities` | query | — | Stub (returns empty). |
| `adminPopulateAndSync` | mutation (admin) | — | Backfill CoinGecko ids + run market sync. |
| `adminDebugStablecoin` | query | `{ ticker }` | Diagnostic: DB row vs CoinGecko vs DeFiLlama. |

---

## 2. Public REST API — `server/api/v1.ts`

Read-only, CORS-open, no auth. Same canonical-merged data as the UI. Mounted at
`/api/v1`. Shares the public rate limiter.

| Endpoint | Returns |
|---|---|
| `GET /api/v1/stablecoins` | List with `currency`, `chain`, `status`, `search`, `sort`, `order`, `page`, `limit`. |
| `GET /api/v1/stablecoins/:ticker` | One coin (by ticker or slug) + safety grade. |
| `GET /api/v1/stablecoins/:ticker/safety` | Safety grade + pillars only. |
| `GET /api/v1/stats` | Headline counts, total mcap/volume, backing split. |
| `GET /api/v1/currencies` | Breakdown by peg currency. |
| `GET /api/v1/chains` | Breakdown by chain. |

## 2b. MCP Server — `server/api/mcp.ts`

Model Context Protocol over HTTP (JSON-RPC 2.0) at `/api/mcp`. `GET` returns a tool
manifest; `POST` handles `initialize`, `tools/list`, `tools/call`. Tools:
`list_stablecoins`, `get_stablecoin`, `get_safety_grade`, `compare_stablecoins`
(2–5 coins), `get_market_stats`.

## 2c. Other Express routes — `server/_core/index.ts`

| Route | Purpose |
|---|---|
| `GET /sitemap.xml` | Dynamic sitemap (cached). |
| `GET /llms.txt` | LLM-discovery descriptor. |
| `GET /embed/safety/:ticker` | Embeddable SVG safety badge. |
| `GET /og/coin/:slug`, `/og/vs/:slug`, `/og/region/:slug`, `/og/page/:slug`, `/og/content/:kind/:slug` | Open Graph card images (SVG→PNG via sharp). |
| `GET /img` | On-the-fly image resize/proxy for R2/CDN originals (allowlisted hosts). |
| `GET /r/:slot` | Ad-slot redirect. |
| `GET /api/admin/*` | Admin ops (sync-status, audit, tickers, catalogue-diff, run-drama-job, catalogue-dryrun, trace/:ticker) — gated by `requireAdminHttp`. |
| `POST /api/oauth/start`, `GET /api/oauth/callback` | Legacy Manus OAuth (being retired). |

---

## 3. Server Services (`server/services/*`)

| Module | Key exports | Purpose |
|---|---|---|
| `snapshots.ts` | `snapshotQuery`, `refreshSnapshot`, `warmSnapshots` | DB-backed snapshot cache (survives restarts; request coalescing; per-key TTL). |
| `safety.ts` | `scoreLiveCoin`, `scoreCatalogue`, `buildSafetyLeaderboard`, `buildSafetyRanked`, `loadReservesMap` | Computes A–D safety grades from the catalogue + reserves. |
| `coingecko.ts` | `fetchCoinGeckoMarketData`, `fetchCoinGeckoStablecoinCatalogue`, `fetchCoinGeckoCoinDetail`, `fetchCoinGeckoHistoricalData`, `getCoinGeckoId` | CoinGecko client (prices, catalogue, detail, history). Primary market source. |
| `defillama.ts` | `fetchDefillamaStablecoins`, `mapBackingType`, `extractBlockchains`, `mapPegTypeToCurrency`, `findBySymbol` | DeFiLlama stablecoin client + mappers. Fallback/secondary source. |
| `defillama-yields.ts` | `getStablecoinYields` | Per-ticker DeFi APY/pool data. |
| `sync-stablecoins.ts` | `syncStablecoinMarketData`, `syncStablecoinStaticData`, `scrubLegacyStablecoinJunk`, `calculatePegMetrics`, `getSyncStatus` | The fast (prices) + slow (logos/chains) market-data sync jobs. |
| `catalogue-sync.ts` | `runCatalogueSync`, `buildCandidates`, `dryRunClassification`, `getLastCatalogueSyncSummary` | Classifier-gated catalogue intake (insert/retire/dedupe) every 12h. |
| `classifier.ts` | `classify`, `classifyMany` | Decides whether a candidate is a tracked stablecoin (peg + backing + mcap floor + overrides). |
| `upstream-market.ts` | `isUpstreamConfigured`, `fetchUpstreamMarketPage`, `fetchAllUpstreamMarket` | Optional upstream `/market` API client (opt-in). |
| `sync-upstream-catalogue.ts` | `syncUpstreamCatalogue`, `decideUpstreamCoin`, `upstreamRowId` | Upstream catalogue sync (insert new + refresh market). |
| `sync-stablecoins-from-upstream.ts` | `runUpstreamEnrichment` | Backfills NULL metadata fields from the upstream API. |
| `reserves` (dir) | `readReserves`, `runAndTrackReservesSync`, `RESERVE_COVERAGE_TICKERS` | Per-issuer reserve-composition scrapers (USDC/USDT/USDS/TUSD/EURC, etc.). |
| `fx-corridor.ts` | `getCorridors`, `getCorridorStress` | FX corridor records + Corridor Stress (on-chain stable rate vs OXR/Frankfurter). |
| `indices.ts` | `getIndices` | Assembles the four headline indices to the methodology spec. |
| `em-liquidity.ts` | `getEmLiquidity` | Emerging-market stablecoin TVL vs 90-day baseline. |
| `market-context.ts` | `getCryptoFearGreed`, `getGlobalMarket`, `getDefiTvl`, `getEthGas` | Free market-context fetchers (alternative.me, CoinGecko, DefiLlama, Etherscan). |
| `risk-feeds.ts` | `getHacksFeed`, `getRedditPanic` | DeFi hacks feed + Reddit panic signal. |
| `news-drama.ts` | `syncDramaCards`, `readDramaCards`, `buildDramaCards`, `scoreArticle`, `getNewsApiDiag` | Daily NewsAPI + CryptoPanic "drama" pipeline (scored news cards). |
| `movers.ts` | `getMoversReport`, `snapshotDailyMcaps`, `ensureMoversSchema` | 7-day mcap movers + new launches from daily snapshots. |
| `issuance-flow.ts` | `getIssuanceFlow` | Net 24h mint/burn per top stablecoin. |
| `price-history.ts` | `fetchPriceHistory` | Historical price series orchestrator (DB → CoinGecko). |
| `price-history-snapshot.ts` | `snapshotTodayPrices` | Daily price-history snapshot writer. |
| `swap-quotes.ts` | `getSwapQuote`, `validateAddress`, `quoteSend` | Swap/send quote logic from cached prices. |
| `bitquery.ts` | `fetchTopHolders`, `fetchTopCorridor`, `bitqueryEnabled` | On-chain top-holder data (gated on `BITQUERY_API_KEY`). |
| `bloomberg-schema.ts` | `ensureBloombergSchema`, `getCoinEvents`, `addCoinEvent`, `upsertAlert`, `getActiveAlerts`, `markAlertFired`, `getPriceHistoryFromDb`, `upsertDailyPrice`, `deleteAlertByEmail` | Coin-events + user-alerts + price-history table helpers. |
| `x-voices.ts` / `apify-voices.ts` | `getTopVoicesPosts`, `curatedVoicesFallback` / `fetchVoicesFromApify` | "Top Voices" X feed (Apify scraper → X API → curated fallback). |
| `email.ts` | `sendDepegAlert`, `sendNewsletterWelcome` | Transactional email (peg alerts, newsletter welcome). |
| `safe-date.ts` | `toIsoSafe`, `toIsoSafeOrNull` | Defensive date→ISO coercion. |

### Core subsystem (`server/_core/*`)

| Module | Key exports | Purpose |
|---|---|---|
| `index.ts` | (app bootstrap) | Builds the Express app, mounts tRPC, REST, MCP, helmet, compression, rate-limits, OG/img/sitemap routes. |
| `scheduler.ts` | `startMarketDataScheduler` | Starts all background sweeps (see §8). |
| `trpc.ts` | `router`, `publicProcedure`, `adminProcedure`, `protectedProcedure`, `assertAdminToken` | tRPC init + auth middleware. |
| `context.ts` | `createContext`, `TrpcContext` | Per-request context (resolves user + Privy identity). |
| `privyAuth.ts` / `privyAdmin.ts` | `verifyPrivyToken`, `isPrivyAdmin` | Privy JWT verification + admin allowlist check (5-min cache). |
| `adminHttp.ts` | `requireAdminHttp` | Gate for raw `/api/admin/*` routes (admin token or Privy bearer). |
| `oauth.ts` | `registerOAuthRoutes` | Legacy Manus OAuth routes. |
| `cookies.ts` | `getSessionCookieOptions` | Session cookie options. |
| `cache-control.ts` | `tRPCCacheControl` | Cache-Control headers for tRPC GETs. |
| `ensure-schema.ts` | `ensureSchema` | Creates/repairs tables on boot. |
| `imageProxy.ts` | `resizeRemoteImage`, `isAllowedImageHost` | Sharp-based remote image resize for `/img` (host allowlist). |
| `ogImage.ts` | `renderOgCard`, `coinCardSvg`, `pageCardSvg`, `svgToPng` | OG card SVG builders + PNG rasteriser. |
| `ogTags.ts` | `getOGDataForUrl(Cached)`, `injectOGTags` | Per-route OG/meta resolution + HTML injection. |
| `safetyBadge.ts` | `safetyBadgeSvg` | SVG for the embeddable `/embed/safety/:ticker` badge. |
| `storageProxy.ts` | `registerStorageProxy` | R2 storage proxy routes. |
| `audit.ts` | `runStablecoinAudit`, `getLiveTickers` | Catalogue health/audit report. |
| `notification.ts` | `notifyOwner` | Owner notification delivery. |
| `dataApi.ts` | `callDataApi` | Generic upstream data-API caller. |
| `llm.ts` / `imageGeneration.ts` / `voiceTranscription.ts` / `map.ts` / `sdk.ts` | `invokeLLM` / `generateImage` / `transcribeAudio` / map helpers / `sdk` | Platform SDK helpers (LLM, image gen, transcription, maps). |
| `env.ts` | `ENV` | Typed environment accessor. |
| `vite.ts` | `setupVite`, `serveStatic` | Dev Vite middleware / prod static serving. |

### Root server modules

| Module | Key exports | Purpose |
|---|---|---|
| `server/db.ts` | `getDb`, `checkDbHealth`, article/glossary/knowledge/research helpers, `insertWaitlistEntry`, `insertStablecoin/CompanySubmission`, `upsertUser` | Drizzle client + query helpers + in-memory caches. |
| `server/cache.ts` | `cachedQuery`, `queryCache` | Generic TTL cache with stale-data fallback. |
| `server/storage.ts` | `storagePut`, `storageGet` | Cloudflare R2 storage (S3 SDK). |
| `server/sitemap.ts` | `generateSitemap` | Dynamic sitemap XML. |
| `server/bootstrap.ts` | (prod entry) | Fails fast on missing `POSTGRES_URL`, then starts the server. |

---

## 4. Shared Libraries (`shared/*`)

| Module | Exports | Purpose |
|---|---|---|
| `safety-score.ts` | `computeSafetyScore`, `WEIGHTS_WITH_RESERVES`, `WEIGHTS_NO_RESERVES`, `methodologySummary`, `SafetyGrade`, `SafetyScore`, `SafetyInput` | The safety-grade methodology: 4 pillars (reserves, backing, stability, maturity) → A–D grade + confidence. |
| `stablecoin-canonical.ts` | `canonicalGroupId`, `variantPenaltyBy`, `VARIANT_NAME_RE` | Canonical grouping key + variant ranking — keeps the merge consistent across read/sync/dedupe. |
| `stablecoin-status.ts` | `deriveStatus`, `STATUS_SORT_RANK`, `StablecoinStatus`, `NEW_LAUNCH_DAYS`, `LOW_CAP_MCAP_USD` | Status taxonomy (active/low-volume/dormant/low-cap/new-launch/rwa-otc/institutional/deprecated). |
| `stablecoin-dormancy.ts` | `isDormant`, `DORMANCY_*` | Dormancy heuristic (has mcap, no real volume 30+ days). |
| `backing-meta.ts` | `BACKING_TYPES`, `normalizeBacking`, `backingFromSlug`, `BackingMeta` | Backing-model taxonomy + normalisation. |
| `yield-classify.ts` | `classifyYield`, `isNativeYieldBearing`, `YieldTier`, `YieldRisk` | Splits/tiers yield (tbill/sustainable/elevated/speculative). |
| `chain-normalize.ts` | `normalizeChainName`, `normalizeChains` | Canonical chain-name aliasing + junk filter. |
| `reserves.ts` | `ReserveSnapshot`, `ReserveConfidence`, `ReserveAssetCategory`, `ReserveCustodian` | Reserve-snapshot types. |
| `stablecoin-issuers.ts` | `resolveIssuer` | Issuer resolution with curated fallbacks. |
| `stablecoin-overrides.ts` | `STABLECOIN_OVERRIDES`, `ClassificationOverride` | Manual accept/reject overrides. |
| `stablecoin-pattern-exclusions.ts` | `checkPatternExclusion`, `isExcludedStablecoin`, `checkBackingTypeExclusion` | Pattern denylist (bridges/wrappers/commodity). |
| `currency-meta.ts` / `currencyMapping.ts` | `currencyMeta`, `getCountryFromCurrency` | Currency metadata + country mapping. |
| `regions.ts` | `getRegionBySlug`, `getRegionByCurrency`, `RegionConfig` | SEA region configs (Philippines, Indonesia, Malaysia, Vietnam). |
| `countryToRegionMapping.ts` | `getRegionFromCountry` | Country→region grouping. |
| `formatDescription.ts` | `formatDescription`, `truncateDescription` | Description cleanup/truncation. |
| `stablecoinData.ts` | `getStablecoinData`, `getAllStablecoins`, `getStablecoinsByCurrency/Country` | Static fallback stablecoin metadata. |
| `upstream-supported.ts` | `UPSTREAM_SUPPORTED_TICKERS`, `isUpstreamSupported`, `UPSTREAM_SWAP_URL`, `UPSTREAM_SITE_URL` | Which tickers a partner swap provider supports (links to the configured provider). |
| `ads.ts` | `adClickHref`, `AdSlotId`, `AdSlotConfig` | Sponsor/ad slot config + click-through. |
| `const.ts` | `COOKIE_NAME`, `OAUTH_STATE_*`, `AXIOS_TIMEOUT_MS`, error messages | Shared constants. |
| `types.ts` | re-exported Drizzle inferred types + `Waitlist` | Shared types. |

---

## 5. Client

### Routes / pages (`client/src/App.tsx` → `client/src/pages/*`)

| Path | Component | What the user sees/does |
|---|---|---|
| `/` | `Home` | Editorial homepage: featured article, indices strip, drama, top voices, safety scores, mini directory, reserves leaderboard. |
| `/stablecoins` | `Stablecoins` (renders `MobileStablecoins` on phones) | The full directory of tracked stablecoins with price/peg, status badges, filters, sort, search. |
| `/stablecoins/:ticker` | `StablecoinDetailNew` | One coin's detail: market data, safety panel, reserves, regulatory timeline, chains/contracts, price chart. |
| `/stablecoins/region/:slug` | `RegionDetail` | Stablecoins for a SEA region (philippines/indonesia/malaysia/vietnam). |
| `/market` | `Market` | Market overview: live indices, peg diversity, total-mcap, fear & greed, market context. |
| `/flow` | `Flow` | Issuance/redemption flow — net 24h mint/burn per top stablecoin. |
| `/safety` | `Safety` | Full safety leaderboard (every rated coin, strongest-first). |
| `/safety/methodology` | `SafetyMethodology` | How the A–D safety grade is computed. |
| `/chains` | `Chains` | Stablecoin landscape per blockchain. |
| `/chains/:chain` | `ChainDetail` | One chain's stablecoins + grade mix. |
| `/currencies` | `Currencies` | Landscape by peg currency. |
| `/currencies/:currency` | `CurrencyDetail` | One currency's stablecoins. |
| `/yield` | `Yield` | Yield landscape — hold-to-earn vs deposit-to-earn, tiered by risk. |
| `/backing` | `Backing` | Landscape by backing model. |
| `/backing/:slug` | `BackingDetail` | One backing model's coins. |
| `/ramps` | `Ramps` | On/off-ramp directory: licensed ramps, card issuers, payment rails. |
| `/dollar-map` | `DollarMap` | World map of FX corridors + corridor stress. |
| `/fx-directory` | `FxDirectory` | Directory of FX/stablecoin companies (with "Add your company"). |
| `/vs/:tickers` | `Compare` | Side-by-side comparison of up to several coins. |
| `/developers` | `Developers` | Developer hub — the public REST API + MCP server docs. |
| `/news` | `News` | Breaking news feed. |
| `/news/:slug` | `ArticleDetail` | One article. |
| `/knowledge` | `KnowledgeCenter` | Knowledge Centre hub. |
| `/knowledge/glossary` · `/.../:slug` | `Glossary` · `GlossaryTerm` | Glossary index + term. |
| `/knowledge/databank` · `/.../:slug` | `Databank` · `DatabankArticle` | Databank index + article. |
| `/knowledge/research` · `/.../:slug` | `Research` · `ResearchReport` | Research index + report. |
| `/about` | `About` | About page. |
| `/admin/articles` | `admin/Articles` | Article CRUD admin (Privy admin required). |
| `*` / `/404` | `NotFound` | 404. |

> **Note:** `Swap.tsx`, `Send.tsx`, and `Community.tsx` exist in `pages/` but are
> **not** wired into the route table (orphaned). The `swap.*`/`send.*` tRPC
> procedures exist on the server; the pages are not currently routed.

### Reusable components (`client/src/components/*`)

| Component | Purpose |
|---|---|
| `Header` | Global nav header. |
| `BreakingNewsTicker` | Fixed news ticker below the header. |
| `SearchModal` | Command-palette search (cmdk). |
| `Logo` / `StablecoinLogo` | Brand logo / coin logo (favicon resolution + fallback). |
| `StablecoinTicker` | Scrolling price ticker. |
| `EarlyAccessModal` / `NewsletterPopup` / `InterviewNotifyModal` | Lead-capture modals. |
| `SubmitStablecoinModal` / `SubmitCompanyModal` | Public submission forms. |
| `AIChatBox` | In-page AI chat widget. |
| `PageTitle` | Document-title/SEO helper. |
| `ErrorBoundary` | Render-error fallback. |
| `DashboardLayout` (+ skeleton) / `AdminLayout` | Layout shells. |
| `FAQAccordion` | FAQ accordion. |
| `ClipCard` / `ClipPlayerModal` | Video clip card + player. |
| **`components/home/`** | Homepage tiles: `EditorialHero`, `IndicesStrip`, `DramaStrip`, `TopVoicesStrip`, `FearGreedTile`, `PulseStrip`, `MiniDirectory`, `ReservesLeaderboard`, `SafetyScoresSection`, `ClipsRail`, `MethodologyModal`, `CommunityBuildInPublic`, `Sponsored*`. |
| **`components/stablecoin/`** | Detail/directory parts: `SafetyPanel`, `ReservesPanel`, `RegulatoryTimeline`, `PegAtlas`, `PegAlertButton`, `PriceChart`/`TvChart`/`TvChart`, `GaugeDial`, `DragRangeChart`, `StablecoinCardGrid`, `StablecoinMiniChartsGrid`, `StablecoinViewToggle`, `StablecoinActiveFilters`, `StablecoinFilterRange`, `StablecoinRightRail`, `StablecoinContextMenu`, `CompareFloatingCTA`, `SwapCTA`, `Promo/SponsoredRow`. |
| **`components/articles/`** | `WireFeed`, `VoiceCard`, `PollCard`, `AMACard`, `InlineSparkline`. |
| **`components/content/`** | `MarkdownBody`, `MarkdownSkeleton`. |
| **`components/ui/`** | shadcn/Radix UI primitives (button, dialog, table, etc.). |

### Hooks (`client/src/hooks/*`)

| Hook | Purpose |
|---|---|
| `useMobile` | Mobile-viewport detection. |
| `useMobilePullToRefresh` | Pull-to-refresh on touch. |
| `useVerticalSwipe` / `useLongPress` | Touch gesture handlers. |
| `useRevealOnScroll` | Scroll-reveal animation trigger. |
| `useScrollRestoration` | Restores scroll position across navigation. |
| `usePersistFn` | Stable function reference. |
| `useComposition` | IME composition-aware input handling. |

### Lib helpers (`client/src/lib/*`)

| Helper | Purpose |
|---|---|
| `trpc.ts` | tRPC + TanStack Query client setup. |
| `auth-context.tsx` / `privy.ts` / `privy-runtime.tsx` | Auth context + Privy wiring. |
| `seo.ts` | SEO/meta helpers. |
| `formatNumber.ts` | Number/currency formatting. |
| `img.ts` | Image URL/proxy helper. |
| `watchlist.ts` | Watchlist (localStorage + server sync). |
| `pegAlerts.ts` | Peg-alert client logic. |
| `stablecoin-filters.ts` | Directory filter logic. |
| `articleUtils.ts` / `articleMedia.ts` / `articleSelection.ts` | Article content cleaning, media, selection. |
| `regionMapping.ts` | Region helpers. |
| `routePrefetch.ts` | Route data prefetch. |
| `viewTransitions.ts` | View-transition animations. |
| `utils.ts` | Misc (cn/classnames, etc.). |

---

## 6. Data Model (`drizzle/schema.ts`)

| Table | Key columns | Stores |
|---|---|---|
| `users` | `openId`, `privyDid`, `email`, `role` | Privy + legacy OAuth users with admin/user role. |
| `userWatchlists` | `userId`, `coinId` | Per-user watchlist (Privy). |
| `pageSnapshots` | `key` (PK), `data` (JSON), `updatedAt` | DB-backed snapshot cache that survives restarts. |
| `waitlist` | `email`, `name`, `pageSource` | Early-access signups. |
| `articles` | `slug`, `content`, `excerpt`, `featured`, `status`, `faqData` | News/blog articles. |
| `articleLikes` / `articleBookmarks` / `articleComments` | `articleId`, `userId` | Article engagement. |
| `glossaryTerms` | `term`, `slug`, `category`, `definition`, `fullContent` | Knowledge-Centre glossary. |
| `knowledgeArticles` | `slug`, `type`, `contentType`, `reportType`, `content` | Learning guides, databank entries, research reports. |
| `publicStablecoins` | `id` (PK = deployment), `ticker` (**not unique**), market + regulatory + chain + reserves columns, `live`, `sparkline` | One row **per on-chain deployment** — collapse by canonical ticker for any user-facing read. |
| *(legacy regional-stats table)* | regional counts | **Deprecated** — no longer written or surfaced in the UI; superseded by the live `stablecoins.getOverviewStats` procedure. Retained only so existing prod rows don't break a schema pull. |
| `newsletterSubscribers` | `email`, `status` | Newsletter opt-ins. |
| `stablecoinSubmissions` | submission fields + `status`, `submitterIp` | Public "Add your stablecoin" queue. |
| `companySubmissions` | submission fields + `status`, `submitterIp` | Public "Add your company" queue. |
| `coinEvents` | `ticker`, `eventDate`, `eventType`, `severity`, `title` | Per-ticker regulatory/milestone timeline. |
| `userAlerts` | `email`, `ticker`, `thresholdBps`, `lastFiredAt` | Persisted peg-deviation alerts. |
| `stablecoinPriceHistory` | `ticker`, `date`, `priceUsd`, `marketCapUsd`, `volume24hUsd` | Daily OHLCV-style price snapshots. |

> The `stablecoin_mcap_history` table (daily total-mcap snapshots, used by movers +
> the total-mcap sparkline) is created/populated by the scheduler at runtime.

---

## 7. Environment Variables (`.env.example`)

| Area | Variable | Purpose | Required |
|---|---|---|---|
| **DB** | `POSTGRES_URL` | PostgreSQL connection string. | Yes |
| **Auth (Privy)** | `PRIVY_APP_ID`, `PRIVY_APP_SECRET`, `PRIVY_JWKS_ENDPOINT`, `ADMIN_PRIVY_ALLOWLIST`, `VITE_PRIVY_APP_ID` | End-user + admin auth; JWT verification; admin allowlist; client app id. | Yes (for auth/admin) |
| **Auth (legacy)** | `VITE_OAUTH_PORTAL_URL`, `VITE_APP_ID`, `BUILT_IN_FORGE_API_KEY/URL` | Legacy Manus OAuth + Forge (being retired). | No |
| **Storage (R2)** | `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CDN_BASE_URL` | Cloudflare R2 media storage + public CDN base. | Only for image upload |
| **Data APIs** | `COINGECKO_API_KEY` | Prices, market caps, sparklines. | Recommended |
| | `OXR_APP_ID` | FX corridor official rates (Frankfurter fallback if unset). | No |
| | `APIFY_API_TOKEN`, `X_BEARER_TOKEN` | Top Voices strip (Apify scraper → X fallback). | No |
| | `NEWSAPI_KEY`, `CRYPTOPANIC_KEY` | Drama news pipeline. | No |
| | `BITQUERY_API_KEY`, `BITQUERY_TOP_HOLDERS_ENABLED` | On-chain top-holders (feature-gated). | No |
| | `ETHEREUM_RPC_URL`, `ETHERSCAN_API_KEY`, `TUSD_POR_AGGREGATOR` | Reserves scrapers (Chainlink PoR etc.). | No |
| | `STABLECOIN_API_BASE_URL`, `STABLECOIN_API_KEY` | **Opt-in** upstream catalogue/market enrichment. **Disabled unless `STABLECOIN_API_BASE_URL` is set** — the template ships with seed data and runs fine without it. | No |
| **App / Misc** | `JWT_SECRET` | Session-cookie signing secret. | Yes |
| | `ADMIN_TOKEN` | Static token for `adminSeed.*` mutations. | For admin ops |
| | `SEED_AUTOLOAD` | `1` = run seed upsert on every boot. | No (default 0) |
| | `UPSTREAM_SYNC_ONCE` | `1` = one-time boot-time upstream full sync (needs upstream vars). | No (default 0) |
| | `BUILD_SHA` | Git SHA for diagnostics (CI-injected). | No |
| | `VITE_ANALYTICS_ENDPOINT`, `VITE_ANALYTICS_WEBSITE_ID` | Optional Umami analytics. | No |

---

## 8. Scheduler Sweeps (`server/_core/scheduler.ts`)

`startMarketDataScheduler()` runs at boot. All sweeps are idempotent.

| Sweep | Cadence | What it does |
|---|---|---|
| Legacy scrub | boot +5s | Nulls legacy junk fields. |
| Bloomberg schema init | boot +8s | Creates coin-events / alerts / price-history tables. |
| Upstream one-time full sync | boot +15s (if `UPSTREAM_SYNC_ONCE=1`) | Inserts coins the upstream has that we don't. |
| Seed autoload | boot +7s (if `SEED_AUTOLOAD=1`) | Upsert from the seed JSON. |
| Cleanup-excluded | boot +20s | Retires denylist/commodity rows. |
| Reactivate | boot +22s | Restores rows passing current inclusion policy. |
| Dedupe | boot +25s | Collapses duplicate deployment rows. |
| Catalogue sync | boot +120s, then 12h | Classifier-gated insert/retire/dedupe + stale sweep. |
| Fast market sync | boot +10s, then 15m | Price/mcap/volume/change/supply/sparkline. |
| Upstream market sync | boot +2m, then 15m | Refreshes market data on covered coins (opt-in). |
| Slow static sync | boot +30s, then 7d | Fills missing logos/chains/contracts/socials. |
| Upstream enrichment | boot +45s, then 7d | Backfills NULL metadata (opt-in). |
| Reserves sync | boot +60s, then 24h | Reserve-composition scrape per issuer. |
| Drama cards | boot +90s, then daily 02:00 UTC | News pipeline. |
| Market-context warm | boot +12s, then 15m | F&G, global mcap, DeFi TVL, ETH gas, issuance flow. |
| Risk-feeds warm | boot +15s, then 30m | Hacks + Reddit. |
| Movers snapshot/report | boot +2m, then 24h/1h | Daily mcap snapshot + hourly movers recompute. |
| Price-history snapshot | daily 00:15 UTC | Appends today's price per coin. |
| Peg-alert checker | boot +30s, then 5m | Fires email alerts on threshold breach (4h cooldown). |

---

## 9. NPM Scripts (`package.json`)

| Script | Command | Purpose |
|---|---|---|
| `dev` | `tsx watch server/_core/index.ts` | Dev server (hot reload). |
| `build` | `postinstall.sh` + `vite build` + esbuild(server) | Production build (client bundle + server ESM bundle). |
| `start` | `node dist/bootstrap.js` | Run the production build. |
| `check` | `tsc --noEmit` | TypeScript type check (0 errors required). |
| `format` | `prettier --write .` | Format. |
| `test` | `vitest run` | Run tests. |
| `db:push` | `drizzle-kit push` | Push schema to PostgreSQL. |
| `db:migrate` | `drizzle-kit generate && migrate` | Generate + apply migrations. |
| `seed:stablecoins` | `tsx server/scripts/cli-load-seed.ts` | Manual seed upsert. |
| `backfill:history` | `tsx server/scripts/backfill-price-history.ts` | Backfill price history. |
| `upstream:dry-run` / `upstream:sync` | `tsx server/scripts/upstream-sync-*.ts` | Preview / run the upstream catalogue sync. |
| `verify:mount` / `verify:client` / `verify:csp` / `verify:mobile` | `node scripts/*-check.mjs` | Post-build smoke checks (mount, client crash, CSP, mobile). |

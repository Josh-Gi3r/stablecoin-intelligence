import "dotenv/config";
import express from "express";
import compression from "compression";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { tRPCCacheControl } from "./cache-control";
import { generateSitemap } from "../sitemap";
import { coinCardSvg, pageCardSvg, renderOgCard, type CoinCardData } from "./ogImage";
import { safetyBadgeSvg } from "./safetyBadge";
import { snapshotQuery } from "../services/snapshots";
import { resizeRemoteImage, isAllowedImageHost } from "./imageProxy";
import { getStablecoinByTicker, getGlossaryTermBySlug, getDatabankArticleBySlug, getResearchReportBySlug } from "../db";
import { AD_SLOTS, type AdSlotId } from "@shared/ads";
import { getSyncStatus } from "../services/sync-stablecoins";
import { cachedQuery } from "../cache";
import { startMarketDataScheduler } from "./scheduler";
import { ensureSchema } from "./ensure-schema";
import { ensureLaunchArticle } from "../scripts/ensure-launch-article";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { requireAdminHttp } from "./adminHttp";
import { v1Router } from "../api/v1";
import { mcpRouter } from "../api/mcp";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  console.log("[Startup] Database: drizzle-orm + postgres-js");
  console.log("  Node version:", process.version);
  console.log("  Platform:", process.platform);
  console.log("  Architecture:", process.arch);

  const app = express();
  const server = createServer(app);

  // gzip/brotli all responses (esp. the ~500KB stablecoin market JSON). Must be
  // one of the first middlewares so every downstream response is compressed.
  app.use(compression());

  // Trust the Railway edge proxy so req.ip and x-forwarded-* are accurate
  // (required for correct rate limiting and secure-cookie detection).
  app.set("trust proxy", 1);

  // Security headers, including a real Content-Security-Policy.
  //
  // The high-value anti-XSS directives are STRICT and were verified clean
  // against the production build with a headless browser (scripts/csp-check.mjs
  // loads /, /stablecoins, /news and asserts zero violations):
  //   script-src 'self'   — no 'unsafe-inline'. This is why index.html no longer
  //                         carries an inline analytics <script> or a font
  //                         onload= handler; both moved into bundled main.tsx.
  //   object-src 'none', base-uri 'self', frame-ancestors 'self', form-action 'self'
  //
  // The directives the deferred Privy/wallet sign-in path needs are deliberately
  // permissive: that flow only activates on admin login (can't be exercised
  // headless), and these directives don't execute code, so https:/wss: is a safe
  // trade — connect-src (wallet RPC + WalletConnect relay + tRPC), frame-src
  // (Privy auth iframes), img-src (R2/CoinGecko logos). *.privy.io is allowed in
  // script-src as cheap insurance for the lazy-loaded SDK.
  //
  // If you add inline scripts, re-run `node scripts/csp-check.mjs` before
  // shipping — a violation there means the page would break in production.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          // static.cloudflareinsights.com = Cloudflare Web Analytics beacon,
          // auto-injected at the edge now that example.com is proxied through
          // Cloudflare. The live break-test caught the strict policy blocking it
          // on every route (its beacon POST is already covered by connect-src https:).
          scriptSrc: ["'self'", "https://*.privy.io", "https://static.cloudflareinsights.com"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:", "https:"],
          // media-src MUST be set explicitly: without it, <video>/<audio> fall
          // back to default-src 'self', which blocks the clip videos served from
          // R2 (pub-*.r2.dev). That's what broke every clip after CSP went strict.
          mediaSrc: ["'self'", "data:", "blob:", "https:"],
          connectSrc: ["'self'", "https:", "wss:"],
          frameSrc: ["'self'", "https:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
          upgradeInsecureRequests: [],
        },
      },
      // The Coinbase / Base wallet SDKs (pulled in via Privy) break when
      // Cross-Origin-Opener-Policy is set, and cross-origin media (R2 CDN,
      // CoinGecko images) needs these relaxed. Keep the rest (HSTS, noSniff,
      // frameguard, referrer-policy).
      crossOriginOpenerPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
    })
  );

  // Permissions-Policy: deny powerful browser features this app never uses
  // (helmet doesn't set this header). Pure hardening with no breakage risk —
  // a stablecoin data + email/Google/Twitter-auth site has no reason to request
  // camera / microphone / geolocation, and we opt out of Topics-API tracking.
  app.use((_req, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), browsing-topics=()",
    );
    next();
  });

  // Rate limiting: lenient on the public API, strict on the admin routes.
  const apiLimiter = rateLimit({ windowMs: 60_000, max: 300, standardHeaders: true, legacyHeaders: false });
  const adminLimiter = rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false });
  app.use("/api/trpc", apiLimiter);
  // Gate + throttle every raw /api/admin/* route (they live outside tRPC).
  app.use("/api/admin", adminLimiter, requireAdminHttp);

  // HTTPS + canonical domain redirect (production only)
  // Redirects http:// → https:// and www.example.com → example.com
  if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
      const host = req.headers.host || "";
      const proto = (req.headers["x-forwarded-proto"] as string) || req.protocol;
      const isHttps = proto === "https";
      const isWww = host.startsWith("www.");

      if (!isHttps || isWww) {
        const canonicalHost = isWww ? host.replace(/^www\./, "") : host;
        const redirectUrl = `https://${canonicalHost}${req.originalUrl}`;
        return res.redirect(301, redirectUrl);
      }
      next();
    });
  }

  // Body parser. 1mb is ample — there are no file uploads through Express
  // (media goes to R2 directly); a large limit is just a DoS amplifier.
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  // Sitemap route
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const sitemap = await cachedQuery("sitemap.xml", generateSitemap, {
        ttl: 5 * 60 * 1000,
      });
      res.header("Content-Type", "application/xml");
      res.header(
        "Cache-Control",
        "public, max-age=300, stale-while-revalidate=3600"
      );
      res.send(sitemap);
    } catch (error) {
      console.error("Error generating sitemap:", error);
      res.status(500).send("Error generating sitemap");
    }
  });

  // ── llms.txt — agentic discoverability ─────────────────────────────────────
  // Tells AI answer engines (ChatGPT, Perplexity, Claude, Gemini) what Stablecoin Intelligence is
  // and where the data lives, so they can cite us as the stablecoin source. See
  // https://llmstxt.org. Static content, cached hard.
  const LLMS_TXT = `# Stablecoin Intelligence — Stablecoin Intelligence

> Stablecoin Intelligence is the comprehensive intelligence platform for the stablecoin economy: live data on 500+ stablecoins, independent A–D safety grades, news, and research. It is the only major stablecoin tracker that grades how safe each coin actually is.

## Core pages
- [Stablecoin Directory](https://example.com/stablecoins): Live price, market cap, peg, 24h volume, yield, and chain coverage for every tracked stablecoin — sortable by safety grade.
- [Safety Scores](https://example.com/safety): Independent A–D safety grades for every stablecoin, scored on reserve transparency, backing, peg stability, and maturity.
- [The Wire](https://example.com/news): Stablecoin news, regulation, and market analysis.
- [Knowledge](https://example.com/knowledge): Glossary, databank, and research reports on stablecoins.
- [FX Directory](https://example.com/fx-directory): Companies building the stablecoin ecosystem.

## Per-coin data
Each stablecoin has a page at https://example.com/stablecoins/{ticker} (for example https://example.com/stablecoins/usdc) with live market data, its chain + contract footprint, reserves, and an independent safety grade.

## Sitemap
https://example.com/sitemap.xml

## About
Safety grades are computed transparently from reserve attestations, backing type, peg behaviour, and maturity — never paid placements. Market caps are canonically merged (one row per asset, not per chain deployment) so the coin counts and totals are honest.
`;
  app.get("/llms.txt", (_req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    res.send(LLMS_TXT);
  });

  // ── Embeddable safety badge ────────────────────────────────────────────────
  // /embed/safety/:ticker.svg — a cross-origin SVG an issuer or site can drop in
  // to show Stablecoin Intelligence's independent grade for a coin. Shares the cached safety:ranked
  // computation with the tRPC endpoint, so it's a cache hit in steady state.
  app.get("/embed/safety/:ticker", async (req, res) => {
    const ticker = req.params.ticker.replace(/\.svg$/i, "").toUpperCase().slice(0, 12);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    try {
      const ranked = await snapshotQuery("safety:ranked", 60 * 60 * 1000, async () => {
        const { buildSafetyRanked } = await import("../services/safety");
        const { getMergedCatalogue } = await import("../routers/stablecoins");
        return buildSafetyRanked(await getMergedCatalogue());
      });
      const coin = ranked.coins.find((c) => c.ticker.toUpperCase() === ticker);
      res.send(safetyBadgeSvg({ ticker, grade: coin?.grade ?? "UNRATED", overall: coin?.overall ?? null }));
    } catch (e) {
      console.error(`[badge] safety badge failed for "${ticker}":`, e);
      res.send(safetyBadgeSvg({ ticker, grade: "UNRATED", overall: null }));
    }
  });

  // ── Dynamic Open Graph card images (1200×630 PNG) ──────────────────────────
  // Referenced as og:image from _core/ogTags.ts. Rendered from SVG via sharp
  // (_core/ogImage.ts), cached in-process; long Cache-Control so the CDN/crawlers
  // cache too. Any failure degrades to the static branded preview.
  const OG_PAGE_CARDS: Record<string, { eyebrow: string; title: string; subtitle: string }> = {
    home: { eyebrow: "STABLECOIN INTELLIGENCE", title: "Stablecoin News & Data", subtitle: "The living magazine for the stablecoin economy" },
    stablecoins: { eyebrow: "DIRECTORY", title: "Live Stablecoin Prices & Data", subtitle: "500+ coins — price, market cap, peg & volume" },
    news: { eyebrow: "NEWS", title: "Stablecoin News", subtitle: "Breaking news and analysis, updated continuously" },
    knowledge: { eyebrow: "KNOWLEDGE", title: "Stablecoin Knowledge Center", subtitle: "Glossary, databank & research" },
    about: { eyebrow: "ABOUT", title: "About Stablecoin Intelligence", subtitle: "Stablecoin intelligence" },
    community: { eyebrow: "COMMUNITY", title: "Stablecoin Intelligence Community", subtitle: "Discussion, prompts & voice rooms — coming soon" },
    "fx-directory": { eyebrow: "DIRECTORY", title: "FX Directory", subtitle: "300+ companies building the stablecoin ecosystem" },
    "dollar-map": { eyebrow: "DOLLAR MAP", title: "Where Stablecoins Move", subtitle: "Live remittance corridors, volume & FX" },
  };
  const sendOgPng = (res: express.Response, buf: Buffer) => {
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    res.send(buf);
  };
  const ogFallback = (res: express.Response) => res.redirect(302, "/og/stablecoinintel-preview.png");

  app.get("/og/coin/:slug", async (req, res) => {
    const slug = req.params.slug.replace(/\.png$/i, "");
    try {
      const coin = await getStablecoinByTicker(slug);
      const data: CoinCardData = coin
        ? { ticker: coin.ticker, name: coin.name, price: coin.price, marketCap: coin.marketCap, pegCurrency: coin.pegCurrency, chainCount: coin.chainCount }
        : { ticker: slug.replace(/-/g, " "), name: "Stablecoin", price: null, marketCap: null, pegCurrency: "USD", chainCount: 0 };
      sendOgPng(res, await renderOgCard(`coin:${slug.toLowerCase()}`, () => coinCardSvg(data), Date.now()));
    } catch (e) {
      console.error(`[og] coin card failed for "${slug}":`, e);
      ogFallback(res);
    }
  });

  app.get("/og/vs/:slug", async (req, res) => {
    const slug = req.params.slug.replace(/\.png$/i, "");
    try {
      const syms = slug.split("-").filter(Boolean).map((s) => s.toUpperCase());
      const title = syms.length >= 2 ? `${syms[0]} vs ${syms[1]}` : syms.join(" ") || "Compare";
      sendOgPng(res, await renderOgCard(`vs:${slug.toLowerCase()}`, () => pageCardSvg({ eyebrow: "COMPARISON", title, subtitle: "Price, market cap, peg stability & risk, side by side" }), Date.now()));
    } catch (e) {
      console.error(`[og] vs card failed for "${slug}":`, e);
      ogFallback(res);
    }
  });

  app.get("/og/region/:slug", async (req, res) => {
    const slug = req.params.slug.replace(/\.png$/i, "");
    try {
      const name = slug.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
      sendOgPng(res, await renderOgCard(`region:${slug.toLowerCase()}`, () => pageCardSvg({ eyebrow: "REGION", title: `${name} Stablecoins`, subtitle: "Market, issuers, local pegs & regulation" }), Date.now()));
    } catch (e) {
      console.error(`[og] region card failed for "${slug}":`, e);
      ogFallback(res);
    }
  });

  app.get("/og/page/:slug", async (req, res) => {
    const slug = req.params.slug.replace(/\.png$/i, "");
    const card = OG_PAGE_CARDS[slug];
    if (!card) return ogFallback(res);
    try {
      sendOgPng(res, await renderOgCard(`page:${slug}`, () => pageCardSvg(card), Date.now()));
    } catch (e) {
      console.error(`[og] page card failed for "${slug}":`, e);
      ogFallback(res);
    }
  });

  // Content detail cards — /og/content/:kind/:slug.png for glossary terms,
  // databank + research articles. Title-based, looked up via the same DB
  // helpers ogTags uses (so only real content renders a titled card).
  const OG_CONTENT: Record<string, { eyebrow: string; subtitle: string; get: (s: string) => Promise<any>; title: (r: any) => string | undefined }> = {
    glossary: { eyebrow: "GLOSSARY", subtitle: "Stablecoin Intelligence Stablecoin Glossary", get: getGlossaryTermBySlug, title: (r) => r?.term },
    databank: { eyebrow: "DATABANK", subtitle: "Stablecoin Intelligence Knowledge", get: getDatabankArticleBySlug, title: (r) => r?.title },
    research: { eyebrow: "RESEARCH", subtitle: "Stablecoin Intelligence Research", get: getResearchReportBySlug, title: (r) => r?.title },
  };
  app.get("/og/content/:kind/:slug", async (req, res) => {
    const cfg = OG_CONTENT[req.params.kind];
    if (!cfg) return ogFallback(res);
    const slug = req.params.slug.replace(/\.png$/i, "");
    try {
      const row = await cfg.get(slug).catch(() => null);
      const title = (row && cfg.title(row)) || slug.replace(/[-_]/g, " ");
      sendOgPng(res, await renderOgCard(`content:${req.params.kind}:${slug.toLowerCase()}`, () => pageCardSvg({ eyebrow: cfg.eyebrow, title, subtitle: cfg.subtitle }), Date.now()));
    } catch (e) {
      console.error(`[og] content card failed for ${req.params.kind}/${slug}:`, e);
      ogFallback(res);
    }
  });

  // On-the-fly image resizer — /img?src=<url>&w=<width> serves a WebP scaled to
  // width from our R2/CDN originals (see imageProxy.ts). Falls back to the
  // original URL on any rejection/failure so the image always loads.
  app.get("/img", async (req, res) => {
    const src = String(req.query.src || "");
    const w = parseInt(String(req.query.w || "640"), 10);
    try {
      const out = await resizeRemoteImage(src, w, Date.now());
      if (!out) {
        // Degrade gracefully ONLY for our own image hosts. Never 302 to an
        // arbitrary user-supplied URL: that would be an open redirect (phishing
        // under the example.com domain) and an SSRF pivot — resizeRemoteImage's
        // fetch would chase a redirect off an allowed origin to an internal host.
        if (isAllowedImageHost(src)) return res.redirect(302, src);
        return res.status(400).end();
      }
      res.setHeader("Content-Type", out.type);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.send(out.buf);
    } catch (e) {
      console.error("[img] resize failed:", (e as Error).message);
      if (isAllowedImageHost(src)) return res.redirect(302, src);
      res.status(500).end();
    }
  });

  // Sync status — public read-only endpoint to confirm whether the upstream is being
  // used or we silently fell back. Surfaces the last sync's seraOk + counts.
  app.get("/api/admin/sync-status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(getSyncStatus());
  });

  // One-shot completeness audit. Iterates every live stablecoin and reports
  // per-field coverage, freshness buckets, reserves snapshot status, and the
  // worst offenders missing critical fields. Read-only, no auth — every
  // value reported is already exposed on the public directory.
  app.get("/api/admin/audit", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { runStablecoinAudit } = await import("./audit");
      const report = await runStablecoinAudit();
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Plain ticker list — every live stablecoin's symbol, sorted. Useful for
  // diffing against external catalogues (CoinGecko, DeFiLlama) to find coins
  // we're missing entirely.
  app.get("/api/admin/tickers", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { getLiveTickers } = await import("./audit");
      const tickers = await getLiveTickers();
      res.json({ count: tickers.length, tickers });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Catalogue diff — surfaces the last catalogue-sync run's accept/reject
  // decisions with reasons. Used to spot misclassifications and add new
  // entries to shared/stablecoin-overrides.ts when needed. The accept/reject
  // counts at the top tell at a glance whether the classifier is too strict
  // or too loose.
  app.get("/api/admin/catalogue-diff", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { getLastCatalogueSyncSummary } = await import("../services/catalogue-sync");
      const summary = getLastCatalogueSyncSummary();
      if (!summary) {
        res.json({ status: 'pending', message: 'No catalogue sync has completed yet — check back in a moment.' });
        return;
      }
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Manual trigger for the daily drama-cards pipeline. Intended for an
  // operator to run after editing scoring rules or when a story breaks
  // outside the 24h cadence window. Does the same work as the scheduler.
  app.post("/api/admin/run-drama-job", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { syncDramaCards } = await import("../services/news-drama");
      const cards = await syncDramaCards();
      res.json({ ok: true, count: cards.length, cards });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Dry-run classification — fetches the upstream catalogues, runs them
  // through the classifier, but writes NOTHING to the DB. Used to preview
  // what the next sync would do, e.g. after editing override rules.
  app.get("/api/admin/catalogue-dryrun", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { dryRunClassification } = await import("../services/catalogue-sync");
      const result = await dryRunClassification();
      // Compact summary — full result list can be large.
      const accepts = result.results.filter(r => r.accept);
      const rejects = result.results.filter(r => !r.accept);
      res.json({
        fetchedAt: result.fetchedAt,
        cgCount: result.cgCount,
        llamaCount: result.llamaCount,
        candidateCount: result.candidateCount,
        acceptCount: accepts.length,
        rejectCount: rejects.length,
        accepts,
        // Reject sample — top 50 by market cap so the biggest "missing" coins surface.
        rejectsSample: rejects
          .filter(r => (r.marketCap ?? 0) > 0)
          .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
          .slice(0, 50),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Per-ticker provenance trace. Fetches the ticker LIVE from every upstream
  // (CoinGecko + DefiLlama) and the DB, returning all three side-by-side so
  // the caller can prove which API a particular rate came from. No auth — this
  // endpoint reads only public data and never mutates state.
  app.get("/api/admin/trace/:ticker", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const ticker = String(req.params.ticker || "").toUpperCase();
    if (!ticker) {
      res.status(400).json({ error: "ticker required" });
      return;
    }

    const result: Record<string, unknown> = {
      ticker,
      timestamp: new Date().toISOString(),
    };

    // ── DB row ────────────────────────────────────────────────────────────
    try {
      const { getDb } = await import("../db");
      const { publicStablecoins } = await import("../../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      const db = await getDb();
      if (db) {
        const rows = await db
          .select({
            ticker: publicStablecoins.ticker,
            name: publicStablecoins.name,
            price: publicStablecoins.price,
            marketCap: publicStablecoins.marketCap,
            volume24h: publicStablecoins.volume24h,
            change24h: publicStablecoins.change24h,
            pegCurrency: publicStablecoins.pegCurrency,
            priceSource: publicStablecoins.priceSource,
            updatedAt: publicStablecoins.updatedAt,
          })
          .from(publicStablecoins)
          .where(eq(publicStablecoins.ticker, ticker))
          .limit(1);
        result.db = rows[0] ?? null;
      }
    } catch (err) {
      result.dbError = (err as Error).message;
    }

    // ── CoinGecko live ────────────────────────────────────────────────────
    try {
      const { fetchCoinGeckoStablecoinCatalogue } = await import("../services/coingecko");
      const cgCoins = await fetchCoinGeckoStablecoinCatalogue();
      const match = cgCoins.find((c) => (c.symbol || "").toUpperCase() === ticker);
      result.coingecko = {
        ok: true,
        catalogueSize: cgCoins.length,
        coin: match ?? null,
      };
    } catch (err) {
      result.coingecko = { ok: false, error: (err as Error).message };
    }

    // ── DefiLlama live ────────────────────────────────────────────────────
    try {
      const { fetchDefillamaStablecoins } = await import("../services/defillama");
      const llama = await fetchDefillamaStablecoins();
      const match = llama.find((c) => c.symbol.toUpperCase() === ticker);
      result.defillama = {
        ok: true,
        catalogueSize: llama.length,
        coin: match ?? null,
      };
    } catch (err) {
      result.defillama = { ok: false, error: (err as Error).message };
    }

    res.json(result);
  });

  // Sponsored-slot click tracker. /r/:slot logs the click and 302s to the
  // advertiser URL declared in shared/ads.ts. Keeps tracking centralised so
  // the UI never embeds advertiser URLs directly.
  app.get("/r/:slot", (req, res) => {
    const slot = AD_SLOTS[req.params.slot as AdSlotId];
    if (!slot) {
      res.status(404).send("Unknown sponsor slot");
      return;
    }
    const referrer = req.get("referer") || "(direct)";
    console.log(
      `[ad-click] slot=${slot.id} advertiser="${slot.advertiser}" ref=${referrer}`
    );
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, slot.targetUrl);
  });

  // Storage proxy — serves /manus-storage/* paths by redirecting to signed S3 URLs
  registerStorageProxy(app);
  // OAuth routes: /api/oauth/start (mint CSRF nonce + redirect to portal)
  // and /api/oauth/callback (verify nonce + create session).
  registerOAuthRoutes(app);

  // Public REST API v1 — /api/v1/* (wallets, DeFi protocols, developers)
  app.use("/api/v1", v1Router);
  // MCP server — /api/mcp (AI assistants: Claude, Claude Code, etc.)
  app.use("/api/mcp", mcpRouter);

  // DEV-ONLY: proxy the API to live prod so the real page renders with real data
  // locally (the DB is Railway-only). Strictly gated on DEV_PROXY — never
  // set in prod, so this is a no-op there. Lets us preview /stablecoins + the
  // Peg Atlas against real coins without a local DB.
  if (process.env.DEV_PROXY === "1") {
    const ORIGIN = "https://example.com";
    app.use("/api/trpc", async (req, res) => {
      try {
        const r = await fetch(ORIGIN + req.originalUrl, {
          method: req.method,
          headers: { "content-type": "application/json" },
          body: ["GET", "HEAD"].includes(req.method) ? undefined : JSON.stringify(req.body),
        });
        res.status(r.status);
        res.set("content-type", r.headers.get("content-type") || "application/json");
        res.send(Buffer.from(await r.arrayBuffer()));
      } catch (e) {
        res.status(502).json({ error: "dev-proxy failed: " + (e as Error).message });
      }
    });
    console.log("[dev-proxy] /api/trpc → " + ORIGIN + " (DEV_PROXY=1)");
  } else {
    // tRPC API
    app.use("/api/trpc", tRPCCacheControl);
    app.use(
      "/api/trpc",
      createExpressMiddleware({
        router: appRouter,
        createContext,
      })
    );
  }
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });

  // Heal missing columns before the scheduler touches the DB. Without this,
  // every market-data UPDATE fails with `column "priceSource" does not
  // exist` and prices never refresh. Idempotent — see ensure-schema.ts.
  ensureSchema().catch((err) => {
    console.error('[Boot] ensureSchema failed:', err);
  });

  // One-time launch publish — idempotent, uses the server's own DB connection
  // (no external secret). Self-catching; can never block startup.
  ensureLaunchArticle();

  // Start market data scheduler (the market-data implementation)
  startMarketDataScheduler();

  // Clear any stale in-memory caches from previous hot-reloads
  (global as any).__pricesCache = undefined;
  (global as any).__articleListCache = undefined;
  (global as any).__featuredArticleCache = undefined;
  (global as any).__marketDataCache = undefined;
  console.log('[Cache] Cleared all in-memory caches on startup');

  // Pre-warm all critical caches on startup so the first visitor never waits
  // Runs 3 seconds after server starts to give DB connection time to settle
  setTimeout(async () => {
    const caller = appRouter.createCaller({ user: null } as any);

    // 1. Warm getPrices (homepage stablecoin ticker + featured coins)
    try {
      const prices = await caller.stablecoins.getPrices();
      console.log(`[Cache] Warmed getPrices: ${prices.length} coins`);
    } catch (e: any) {
      console.warn('[Cache] getPrices warm-up failed:', e.message);
    }

    // 2. Warm stablecoins.getAll (stablecoins page full list)
    try {
      const result = await caller.stablecoins.getAll({});
      console.log(`[Cache] Warmed getAll: ${result.stablecoins.length} coins`);
    } catch (e: any) {
      console.warn('[Cache] getAll warm-up failed:', e.message);
    }

    // 3. Warm marketData (stablecoins page full list — slim select)
    try {
      const md = await caller.stablecoins.marketData({});
      console.log(`[Cache] Warmed marketData: ${md.stablecoins.length} coins`);
    } catch (e: any) {
      console.warn('[Cache] marketData warm-up failed:', e.message);
    }

    // 4. Warm articles.getList (homepage news section)
    try {
      const articles = await caller.articles.getList();
      console.log(`[Cache] Warmed articles.getList: ${articles.length} articles`);
    } catch (e: any) {
      console.warn('[Cache] articles.getList warm-up failed:', e.message);
    }

    // 5. Snapshot-backed homepage payloads. Each call populates the
    //    pageSnapshots row + in-memory cache, so the next visitor is
    //    served instantly even after a redeploy.
    const snapshotWarmups: { label: string; run: () => Promise<unknown> }[] = [
      { label: 'indices',       run: () => caller.indices.getAll() },
      { label: 'voices',        run: () => caller.voices.getTop() },
      { label: 'corridors',     run: () => caller.corridors.getAll() },
      { label: 'yields',        run: () => caller.stablecoins.getYields() },
      { label: 'bitquery',      run: () => caller.stablecoins.getBitqueryData() },
      // Sparkline snapshot — pre-builds the full ticker→sparkline map from the
      // DB column so the MINI-CHARTS view renders instantly. We pass any one
      // ticker just to trip the snapshotQuery path.
      { label: 'sparklines',    run: () => caller.stablecoins.getSparklineBatch({ tickers: ['USDT'] }) },
    ];
    await Promise.all(snapshotWarmups.map(async ({ label, run }) => {
      try {
        await run();
        console.log(`[Cache] Warmed snapshot: ${label}`);
      } catch (e: any) {
        console.warn(`[Cache] snapshot warm-up failed for ${label}:`, e.message);
      }
    }));
  }, 3000);
}

startServer().catch(console.error);

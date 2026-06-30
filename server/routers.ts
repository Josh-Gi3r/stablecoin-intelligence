import { COOKIE_NAME } from "@shared/const";
import type { User } from "@shared/types";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, assertAdminToken, publicProcedure, router } from "./_core/trpc";
import { insertWaitlistEntry, insertStablecoinSubmission, insertCompanySubmission, getArticles, getArticlesSummary, invalidateArticleListCache, getArticleBySlug, getFeaturedArticle, createArticle, updateArticle, deleteArticle, getAllGlossaryTerms, getGlossaryTermBySlug, getRelatedGlossaryTerms, createGlossaryTerm, getAllLearningGuides, getLearningGuideBySlug, getAllDatabankArticles, getDatabankArticleBySlug, getAllResearchReports, getResearchReportBySlug } from "./db";
import { z } from "zod";
import { stablecoinsRouter } from "./routers/stablecoins";
import { getTopVoicesPosts, curatedVoicesFallback } from "./services/x-voices";
import { getIndices } from "./services/indices";
import { getCorridors } from "./services/fx-corridor";
import { getSwapQuote, validateAddress, quoteSend } from "./services/swap-quotes";
import { snapshotQuery } from "./services/snapshots";
import { readDramaCards, syncDramaCards, getNewsApiDiag } from "./services/news-drama";
import {
  getCryptoFearGreed,
  getGlobalMarket,
  getDefiTvl,
  getEthGas,
} from "./services/market-context";
import { getHacksFeed, getRedditPanic } from "./services/risk-feeds";
import { getMoversReport } from "./services/movers";
import { getIssuanceFlow } from "./services/issuance-flow";
import { getCoinEvents, addCoinEvent, upsertAlert, deleteAlertByEmail } from "./services/bloomberg-schema";
import { STATIC_COIN_EVENTS } from "./static-data/coin-events";
import { loadSeedStablecoins } from "./scripts/load-seed-stablecoins";
import { cleanupExcludedStablecoins } from "./scripts/cleanup-excluded-stablecoins";
import { syncUpstreamCatalogue } from "./services/sync-upstream-catalogue";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => {
      const { user, privyUser } = opts.ctx;
      if (user) return user;
      // Allowlisted Privy admin: surface a synthetic admin identity so the
      // admin UI recognizes the session without a Manus OAuth user row. The
      // server-side gate (adminProcedure) enforces the same allowlist.
      if (privyUser?.isAdmin) {
        const now = new Date();
        const synthetic: User = {
          id: privyUser.internalId,
          openId: `privy:${privyUser.did}`,
          privyDid: privyUser.did,
          name: privyUser.name,
          email: privyUser.email,
          loginMethod: "privy",
          role: "admin",
          lastSignedIn: now,
          createdAt: now,
          updatedAt: now,
        };
        return synthetic;
      }
      return user;
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // Waitlist registrations for early access
  waitlist: router({
    register: publicProcedure
      .input(
        z.object({
          email: z.string().email(),
          name: z.string().min(1),
          stablecoinChoice: z.string().optional(),
          telegram: z.string().optional(),
          pageSource: z.enum(["home", "news", "swap", "stablecoins", "knowledge", "other"]),
        })
      )
      .mutation(async ({ input }) => {
        await insertWaitlistEntry({
          email: input.email,
          name: input.name,
          stablecoinChoice: input.stablecoinChoice,
          telegram: input.telegram,
          pageSource: input.pageSource,
        });
        return { success: true };
      }),
  }),

  // Public submissions — "Add your stablecoin" (Stablecoins page) and
  // "Add your company" (FX Directory page). Submissions land with
  // status='pending' for manual review. Logos are not uploaded; the website
  // URL is captured and the Logo component resolves a favicon at render
  // time. Submitter IP is captured server-side from the request for spam
  // triage. No auth required — keep the friction low for first-touch.
  submissions: router({
    submitStablecoin: publicProcedure
      .input(
        z.object({
          ticker:            z.string().min(1).max(40),
          name:              z.string().min(1).max(120),
          website:           z.string().url(),
          issuer:            z.string().max(120).optional(),
          backingType:       z.enum(["fiat", "crypto", "commodity", "algorithmic", "hybrid"]).optional(),
          peggedTo:          z.string().max(40).optional(),
          chains:            z.string().max(500).optional(),
          contractAddresses: z.string().max(2000).optional(),
          coingeckoId:       z.string().max(120).optional(),
          twitter:           z.string().max(200).optional(),
          linkedin:          z.string().max(200).optional(),
          telegram:          z.string().max(200).optional(),
          description:       z.string().max(2000).optional(),
          submitterEmail:    z.string().email().optional().or(z.literal("")),
          submitterName:     z.string().max(120).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const ip = (ctx.req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim()
          ?? (ctx.req.socket as any)?.remoteAddress
          ?? null;
        const result = await insertStablecoinSubmission({
          ticker:            input.ticker,
          name:              input.name,
          website:           input.website,
          issuer:            input.issuer || null,
          backingType:       input.backingType || null,
          peggedTo:          input.peggedTo || null,
          chains:            input.chains || null,
          contractAddresses: input.contractAddresses || null,
          coingeckoId:       input.coingeckoId || null,
          twitter:           input.twitter || null,
          linkedin:          input.linkedin || null,
          telegram:          input.telegram || null,
          description:       input.description || null,
          submitterEmail:    input.submitterEmail || null,
          submitterName:     input.submitterName || null,
          submitterIp:       ip,
        });
        return result;
      }),

    submitCompany: publicProcedure
      .input(
        z.object({
          name:           z.string().min(1).max(120),
          website:        z.string().url(),
          section:        z.string().min(1).max(80),
          category:       z.string().max(80).optional(),
          tagline:        z.string().max(200).optional(),
          description:    z.string().max(2000).optional(),
          stage:          z.string().max(80).optional(),
          funding:        z.string().max(200).optional(),
          chains:         z.string().max(500).optional(),
          currencies:     z.string().max(500).optional(),
          investors:      z.string().max(500).optional(),
          founded:        z.string().max(40).optional(),
          twitter:        z.string().max(200).optional(),
          linkedin:       z.string().max(200).optional(),
          submitterEmail: z.string().email().optional().or(z.literal("")),
          submitterName:  z.string().max(120).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const ip = (ctx.req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim()
          ?? (ctx.req.socket as any)?.remoteAddress
          ?? null;
        const result = await insertCompanySubmission({
          name:           input.name,
          website:        input.website,
          section:        input.section,
          category:       input.category || null,
          tagline:        input.tagline || null,
          description:    input.description || null,
          stage:          input.stage || null,
          funding:        input.funding || null,
          chains:         input.chains || null,
          currencies:     input.currencies || null,
          investors:      input.investors || null,
          founded:        input.founded || null,
          twitter:        input.twitter || null,
          linkedin:       input.linkedin || null,
          submitterEmail: input.submitterEmail || null,
          submitterName:  input.submitterName || null,
          submitterIp:    ip,
        });
        return result;
      }),
  }),

  // Stablecoin market data (CoinGecko keyless primary + DeFiLlama fallback).
  stablecoins: stablecoinsRouter,

  // Top Voices — curated X feed. Snapshot served instantly, refreshes in
  // the background every 30 min after a request lands.
  voices: router({
    getTop: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('voices:top20', 30 * 60 * 1000, () => getTopVoicesPosts(20));
      } catch (err) {
        // Only reached on a true cold start (no snapshot anywhere) while the
        // live fetch is failing. Serve the curated roster as profile cards so
        // the strip is NEVER empty — instead of [] (hidden) or a lone card.
        console.error("[tRPC] voices.getTop error — serving curated fallback:", err);
        return curatedVoicesFallback(20);
      }
    }),
  }),

  // Indices — Peg Health, F&G, Corridor Stress, EM Liquidity.
  // Reads from the indices_state table (Phase 2). The scheduler refreshes
  // it every 24h. No per-request compute. snapshotQuery still wraps for
  // request coalescing under load.
  indices: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('home:indices', 5 * 60 * 1000, () => getIndices());
      } catch (err) {
        console.error("[tRPC] indices.getAll error:", err);
        return null;
      }
    }),
  }),

  // Drama cards — refreshed daily at 02:00 UTC from NewsAPI + CryptoPanic
  // by the scheduler (Phase 3). Read-only here. Returns up to 3 cards plus
  // the computedAt timestamp so the UI can render the real age.
  drama: router({
    getCurrent: publicProcedure.query(async () => {
      try {
        const cards = await readDramaCards();
        return {
          cards,
          computedAt: cards[0]?.computedAt ?? null,
          count: cards.length,
        };
      } catch (err) {
        console.error("[tRPC] drama.getCurrent error:", err);
        return { cards: [], computedAt: null, count: 0 };
      }
    }),
  }),

  // Corridors powers the Dollar Map. Snapshot every 15 min.
  corridors: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('corridors:all', 15 * 60 * 1000, () => getCorridors());
      } catch (err) {
        console.error("[tRPC] corridors.getAll error:", err);
        return [];
      }
    }),
  }),

  // Market context — Crypto Fear & Greed (alternative.me), BTC/ETH dominance,
  // total crypto mcap, total DeFi TVL, ETH gas. Pre-warmed by the scheduler;
  // page loads only read from in-memory caches inside each service.
  marketContext: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('marketContext:all', 5 * 60 * 1000, async () => {
          const [fng, global, defiTvl, gas] = await Promise.all([
            getCryptoFearGreed(),
            getGlobalMarket(),
            getDefiTvl(),
            getEthGas(),
          ]);
          return { fearGreed: fng, global, defiTvl, ethGas: gas };
        });
      } catch (err) {
        console.error("[tRPC] marketContext.getAll error:", err);
        return { fearGreed: null, global: null, defiTvl: null, ethGas: null };
      }
    }),
  }),

  // Risk feeds — DeFi hacks (DefiLlama) + Reddit panic signal.
  riskFeeds: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('riskFeeds:all', 10 * 60 * 1000, async () => {
          const [hacks, reddit] = await Promise.all([getHacksFeed(), getRedditPanic()]);
          return { hacks, reddit };
        });
      } catch (err) {
        console.error("[tRPC] riskFeeds.getAll error:", err);
        return { hacks: null, reddit: null };
      }
    }),
  }),

  // Movers — 7d biggest market-cap movers + new launches. Computed from
  // stablecoin_mcap_history snapshot table populated at 00:05 UTC daily.
  movers: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('movers:all', 15 * 60 * 1000, () => getMoversReport());
      } catch (err) {
        console.error("[tRPC] movers.getAll error:", err);
        return null;
      }
    }),
  }),

  // Issuance / Redemption Flow (element #18) — net mint/burn per top fiat-
  // backed stablecoin over 24h. Derived from DefiLlama circulating delta.
  issuanceFlow: router({
    getAll: publicProcedure.query(async () => {
      try {
        return await snapshotQuery('issuanceFlow:all', 15 * 60 * 1000, () => getIssuanceFlow());
      } catch (err) {
        console.error("[tRPC] issuanceFlow.getAll error:", err);
        return null;
      }
    }),
  }),

  // Admin — one-shot data ingest jobs gated by ADMIN_TOKEN. The seed loader
  // imports 516 verified stablecoins from shared/seed/stablecoins-seed.json
  // and is safe to re-run (idempotent upsert).
  adminSeed: router({
    load: publicProcedure
      .input(z.object({
        token: z.string(),
        dryRun: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        assertAdminToken(input.token);
        return await loadSeedStablecoins({ dryRun: input.dryRun });
      }),
    // Retires bridge / wrapper / commodity / synthetic variants that slipped
    // into publicStablecoins. Safe to re-run — only flips live=1 to live=0
    // for rows matching the pattern-exclusion or override denylist.
    cleanupExcluded: publicProcedure
      .input(z.object({ token: z.string() }))
      .mutation(async ({ input }) => {
        assertAdminToken(input.token);
        return await cleanupExcludedStablecoins();
      }),
    // Force a drama-cards refresh now and return the exact NewsAPI
    // diagnostics (HTTP status, NewsAPI code/message, totalResults, key
    // format check) so a misconfigured key / plan is visible instead of
    // silently producing zero cards.
    refreshDrama: publicProcedure
      .input(z.object({ token: z.string() }))
      .mutation(async ({ input }) => {
        assertAdminToken(input.token);
        const cards = await syncDramaCards();
        return { cardCount: cards.length, cards, newsApi: getNewsApiDiag() };
      }),
    // Read-only: inspect the last NewsAPI fetch result without triggering
    // a refresh.
    dramaDiag: publicProcedure
      .input(z.object({ token: z.string() }))
      .query(({ input }) => {
        assertAdminToken(input.token);
        return getNewsApiDiag();
      }),

    // Dry-run the upstream catalogue sync — fetches upstream /market, computes every
    // insert/update/skip decision against the live catalogue, returns the diff.
    // Writes nothing. Use this to preview what upstreamSync would add.
    upstreamDryRun: publicProcedure
      .input(z.object({ token: z.string() }))
      .query(async ({ input }) => {
        assertAdminToken(input.token);
        return await syncUpstreamCatalogue({ dryRun: true });
      }),

    // Run the real upstream catalogue sync — inserts new coins + refreshes market
    // data on existing matches. Non-destructive (never deletes, never flips live).
    // Requires confirm:true so it can't fire by accident.
    upstreamSync: publicProcedure
      .input(z.object({ token: z.string(), confirm: z.literal(true) }))
      .mutation(async ({ input }) => {
        assertAdminToken(input.token);
        return await syncUpstreamCatalogue({ dryRun: false });
      }),
  }),

  // Swap and Send quotes, derived from our cached CoinGecko/DeFiLlama prices.
  swap: router({
    getQuote: publicProcedure
      .input(z.object({
        fromTicker: z.string().min(1),
        toTicker: z.string().min(1),
        fromAmount: z.number().nonnegative(),
      }))
      .query(async ({ input }) => {
        try {
          return await getSwapQuote(input);
        } catch (err) {
          console.error("[tRPC] swap.getQuote error:", err);
          return null;
        }
      }),
  }),
  send: router({
    validate: publicProcedure
      .input(z.object({ address: z.string() }))
      .query(({ input }) => validateAddress(input.address)),
    getQuote: publicProcedure
      .input(z.object({
        ticker: z.string().min(1),
        amount: z.number().nonnegative(),
        network: z.string().default("base"),
      }))
      .query(({ input }) => quoteSend(input)),
  }),

  // Articles for news and blog
  articles: router({
    // Get all published articles (full content — use only for article detail page)
    getAll: publicProcedure.query(async () => {
      try {
        const articles = await getArticles();
        return articles;
      } catch (error) {
        console.error('[tRPC] Error in articles.getAll:', error);
        return [];
      }
    }),

    // Featured article with full content — for homepage featured card only
    // Returns a single article with the content field included (not stripped like getList)
    getFeatured: publicProcedure.query(async () => {
      try {
        return await getFeaturedArticle();
      } catch (error) {
        console.error('[tRPC] Error in articles.getFeatured:', error);
        return null;
      }
    }),

    // Slim list for homepage/news page — no content field, 5-min server cache
    // Payload: ~80KB vs 773KB for getAll
    getList: publicProcedure.query(async () => {
      try {
        // Cap the client payload at the 150 most-recent articles (sorted newest
        // first in getArticlesSummary). The front-page sections, "show all", and
        // recent search all live within this — cutting the /news + home payload
        // ~46% (287KB → ~155KB) and the parse/render that follows. Server-side
        // uses that need the full archive (e.g. the sitemap) still call
        // getArticlesSummary() directly.
        const all = await getArticlesSummary();
        return all.slice(0, 150);
      } catch (error) {
        console.error('[tRPC] Error in articles.getList:', error);
        return [];
      }
    }),

    // Get article by slug
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        try {
          const article = await getArticleBySlug(input.slug);
          return article;
        } catch (error) {
          console.error('[tRPC] Error in articles.getBySlug:', error);
          return null;
        }
      }),

    // Create article — admin-only.
    create: adminProcedure
      .input(
        z.object({
          title: z.string(),
          slug: z.string(),
          content: z.string(),
          excerpt: z.string(),
          category: z.string(),
          author: z.string().optional(),
          publishedAt: z.string().optional(),
          featured: z.boolean().optional(),
          status: z.enum(["draft", "published", "archived"]).optional(),
          image: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const result = await createArticle({
          ...input,
          author: input.author || "Stablecoin Intelligence Research",
          publishedAt: input.publishedAt ? new Date(input.publishedAt) : new Date(),
          featured: input.featured ? 1 : 0,
          status: input.status || "published",
        });
        return result;
      }),

    // Update article — admin-only.
    update: adminProcedure
      .input(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          slug: z.string().optional(),
          content: z.string().optional(),
          excerpt: z.string().optional(),
          category: z.string().optional(),
          author: z.string().optional(),
          publishedAt: z.string().optional(),
          featured: z.boolean().optional(),
          status: z.enum(["draft", "published", "archived"]).optional(),
          image: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, ...updates } = input;
        const result = await updateArticle(id, {
          ...updates,
          publishedAt: updates.publishedAt ? new Date(updates.publishedAt) : undefined,
          featured: updates.featured !== undefined ? (updates.featured ? 1 : 0) : undefined,
        });
        return result;
      }),

    // Delete article — admin-only.
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const result = await deleteArticle(input.id);
        return result;
      }),

    // Migrate articles from articles.ts to database (one-time migration) — admin-only.
    migrate: adminProcedure
      .input(z.array(z.object({
        title: z.string(),
        slug: z.string(),
        content: z.string(),
        excerpt: z.string(),
        category: z.string(),
        publishedAt: z.string(),
        featured: z.boolean().optional(),
      })))
      .mutation(async ({ input }) => {
        const results = [];
        for (const article of input) {
          try {
            const result = await createArticle({
              ...article,
              author: "Stablecoin Intelligence Research",
              publishedAt: new Date(article.publishedAt),
              featured: article.featured ? 1 : 0,
              status: "published",
            });
            results.push({ slug: article.slug, success: true });
          } catch (error) {
            results.push({ slug: article.slug, success: false, error: String(error) });
          }
        }
        return { results, total: input.length };
      }),
  }),

  // Glossary terms for Knowledge Center
  glossary: router({
    // Get all glossary terms with optional category filter
    getAll: publicProcedure
      .input(z.object({
        category: z.enum(["fx_trading", "currency", "payments", "stablecoins", "blockchain", "regulatory"]).optional(),
      }).optional())
      .query(async ({ input }) => {
        const terms = await getAllGlossaryTerms(input?.category);
        return terms;
      }),

    // Get single glossary term by slug
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const term = await getGlossaryTermBySlug(input.slug);
        return term;
      }),

    // Get related terms
    getRelated: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const related = await getRelatedGlossaryTerms(input.slug);
        return related;
      }),

    // Create new glossary term — admin-only.
    create: adminProcedure
      .input(z.object({
        term: z.string(),
        slug: z.string(),
        category: z.string(), // FX and Trading, Currency, Payments, Stablecoins, Blockchain, Regulatory
        definition: z.string(), // 1-2 sentence core definition
        fullContent: z.string(), // Complete markdown content
        relatedTerms: z.string().optional(), // JSON array of slugs
      }))
      .mutation(async ({ input }) => {
        const result = await createGlossaryTerm(input);
        return result;
      }),
  }),

  // Learning guides for Knowledge Center
  learn: router({
    // Get all published learning guides
    getAll: publicProcedure
      .query(async () => {
        const guides = await getAllLearningGuides();
        return guides;
      }),

    // Get single learning guide by slug
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const guide = await getLearningGuideBySlug(input.slug);
        return guide;
      }),
  }),

  // Databank articles for Knowledge Center
  databank: router({
    // Get all published databank articles
    getAll: publicProcedure
      .query(async () => {
        const articles = await getAllDatabankArticles();
        return articles;
      }),

    // Get single databank article by slug
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const article = await getDatabankArticleBySlug(input.slug);
        if (!article) {
          throw new Error('Article not found');
        }
        return article;
      }),
  }),

  // ── Coin events — per-ticker regulatory/milestone timeline ──────────────
  coinEvents: router({
    getByTicker: publicProcedure
      .input(z.object({ ticker: z.string() }))
      .query(async ({ input }) => {
        const upper = input.ticker.toUpperCase();
        // DB first, fallback to static seed
        const dbRows = await getCoinEvents(upper).catch(() => []);
        if (dbRows.length > 0) return dbRows;
        return STATIC_COIN_EVENTS
          .filter(e => e.ticker === upper)
          .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
      }),

    add: adminProcedure
      .input(z.object({
        ticker:      z.string().min(1).max(50),
        eventDate:   z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        eventType:   z.string().min(1).max(40),
        severity:    z.string().optional().default('normal'),
        title:       z.string().min(1).max(500),
        description: z.string().max(2000).optional(),
        sourceUrl:   z.string().url().optional(),
      }))
      .mutation(async ({ input }) => {
        return addCoinEvent({ ...input, ticker: input.ticker.toUpperCase() });
      }),
  }),

  // ── User Alerts — server-persisted peg-deviation notifications ──────────
  alerts: router({
    set: publicProcedure
      .input(z.object({
        email:        z.string().email().max(254),
        ticker:       z.string().min(1).max(50).regex(/^[A-Z0-9]+$/i),
        thresholdBps: z.number().int().min(1).max(1000),
      }))
      .mutation(async ({ input }) => {
        // Normalise email to lowercase to prevent duplicate rows
        const email = input.email.toLowerCase().trim();
        return upsertAlert(email, input.ticker.toUpperCase(), input.thresholdBps);
      }),

    delete: publicProcedure
      .input(z.object({ email: z.string().email().max(254), ticker: z.string().min(1).max(50).regex(/^[A-Z0-9]+$/i) }))
      .mutation(async ({ input }) => {
        await deleteAlertByEmail(input.email.toLowerCase().trim(), input.ticker.toUpperCase());
        return { success: true };
      }),
  }),

  // Research reports for Knowledge Center
  research: router({
    // Get all published research reports
    getAll: publicProcedure
      .query(async () => {
        const reports = await getAllResearchReports();
        return reports;
      }),

    // Get single research report by slug
    getBySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const report = await getResearchReportBySlug(input.slug);
        if (!report) {
          throw new Error('Report not found');
        }
        return report;
      }),
  }),
});

export type AppRouter = typeof appRouter;

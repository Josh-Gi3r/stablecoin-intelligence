/**
 * Drizzle schema — mirrors the existing Railway PostgreSQL tables exactly.
 * This replaces Prisma as the ORM layer. No native binaries, no OpenSSL dependency.
 */
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  json,
  varchar,
  unique,
} from "drizzle-orm/pg-core";

// ─── Users ───────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: text("openId").notNull().unique(),
  // Privy decentralised identifier ("did:privy:..."). Optional so legacy
  // Manus-OAuth admin users keep working.
  privyDid: text("privyDid").unique(),
  name: text("name"),
  email: text("email"),
  loginMethod: text("loginMethod"),
  role: varchar("role", { length: 20 }).default("user"),
  lastSignedIn: timestamp("lastSignedIn"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Per-user watchlist (Privy auth) ──────────────────────────────────────────
export const userWatchlists = pgTable("userWatchlists", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull(),
  coinId: varchar("coinId", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Page snapshots — DB-backed cache that survives restarts ─────────────────
//
// Each key (e.g. "home:indices", "coins:market", "voices:top") owns one row
// with a JSONB payload + updatedAt. The server reads this on every request,
// returns it instantly, and fires an async refresh only when the row is older
// than the snapshot's individual TTL. First-ever request for a key is the
// only path that blocks on an upstream API; everything after that is served
// from the persisted snapshot regardless of cold starts, reloads or extra
// browser tabs.
export const pageSnapshots = pgTable("pageSnapshots", {
  key: varchar("key", { length: 128 }).primaryKey(),
  data: json("data").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Waitlist ─────────────────────────────────────────────────────────────────
export const waitlist = pgTable("waitlist", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  stablecoinChoice: text("stablecoinChoice"),
  telegram: text("telegram"),
  pageSource: text("pageSource").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Articles ─────────────────────────────────────────────────────────────────
export const articles = pgTable("articles", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 500 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  content: text("content").notNull(),
  excerpt: text("excerpt").notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  author: varchar("author", { length: 255 }).notNull(),
  publishedAt: timestamp("publishedAt"),
  featured: integer("featured").default(0),
  status: varchar("status", { length: 20 }).default("draft"),
  image: varchar("image", { length: 500 }),
  source: varchar("source", { length: 255 }),
  readTime: varchar("readTime", { length: 50 }),
  layout: varchar("layout", { length: 20 }),
  likeCount: integer("likeCount").default(0),
  viewCount: integer("viewCount").default(0),
  faqData: json("faqData"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Article Likes ────────────────────────────────────────────────────────────
export const articleLikes = pgTable("articleLikes", {
  id: serial("id").primaryKey(),
  articleId: integer("articleId").notNull(),
  userId: integer("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Article Bookmarks ────────────────────────────────────────────────────────
export const articleBookmarks = pgTable("articleBookmarks", {
  id: serial("id").primaryKey(),
  articleId: integer("articleId").notNull(),
  userId: integer("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Article Comments ─────────────────────────────────────────────────────────
export const articleComments = pgTable("articleComments", {
  id: serial("id").primaryKey(),
  articleId: integer("articleId").notNull(),
  userId: integer("userId").notNull(),
  content: text("content").notNull(),
  parentId: integer("parentId"),
  status: varchar("status", { length: 20 }).default("pending"),
  likeCount: integer("likeCount").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Glossary Terms ───────────────────────────────────────────────────────────
export const glossaryTerms = pgTable("glossaryTerms", {
  id: serial("id").primaryKey(),
  term: varchar("term", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  category: varchar("category", { length: 100 }).notNull(),
  definition: text("definition").notNull(),
  fullContent: text("fullContent").notNull(),
  relatedTerms: text("relatedTerms"),
  faqData: json("faqData"),
  viewCount: integer("viewCount").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Knowledge Articles ───────────────────────────────────────────────────────
export const knowledgeArticles = pgTable("knowledgeArticles", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 500 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  type: varchar("type", { length: 20 }).notNull(),
  contentType: varchar("contentType", { length: 20 }).default("databank"),
  category: varchar("category", { length: 100 }).notNull(),
  publishDate: varchar("publishDate", { length: 20 }),
  reportType: varchar("reportType", { length: 20 }),
  content: text("content").notNull(),
  excerpt: text("excerpt").notNull(),
  author: varchar("author", { length: 255 }).notNull(),
  publishedAt: timestamp("publishedAt"),
  status: varchar("status", { length: 20 }).default("draft"),
  viewCount: integer("viewCount").default(0),
  readTime: varchar("readTime", { length: 50 }),
  faqData: json("faqData"),
  relatedArticles: json("relatedArticles"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Public Stablecoins ───────────────────────────────────────────────────────
//
// IMPORTANT: one row here is ONE on-chain DEPLOYMENT, not one asset. CoinGecko
// /DeFiLlama list every chain + bridge variant separately ("Tether", "Osmosis
// allUSDT", "Map Bridged USDT", "DAI on PulseChain", "USD1 [Old]"...), and
// each variant carries the SAME parent market cap. So `ticker` is NOT unique
// and a naive SELECT/COUNT(*) over this table double-counts.
//
// Every user-facing read (directory list, detail page, headline count, total
// market cap) MUST collapse by canonical ticker first — see
// getMergedCatalogue / collapseToCanonical / mergeAssetRows in
// server/routers/stablecoins.ts. Never surface raw rows or a raw COUNT(*)/SUM.
export const publicStablecoins = pgTable("publicStablecoins", {
  id: varchar("id", { length: 255 }).primaryKey(),
  legacyId: integer("legacyId"),
  name: varchar("name", { length: 255 }).notNull(),
  ticker: varchar("ticker", { length: 50 }).notNull(),
  coingeckoId: varchar("coingeckoId", { length: 255 }),
  defillamaId: varchar("defillamaId", { length: 255 }),
  price: varchar("price", { length: 50 }),
  marketCap: varchar("marketCap", { length: 50 }),
  volume24h: varchar("volume24h", { length: 50 }),
  change24h: varchar("change24h", { length: 50 }),
  priceChange24h: varchar("priceChange24h", { length: 50 }),
  circulatingSupply: varchar("circulatingSupply", { length: 50 }),
  totalSupply: varchar("totalSupply", { length: 50 }),
  backingType: varchar("backingType", { length: 100 }),
  pegCurrency: varchar("pegCurrency", { length: 10 }),
  continent: varchar("continent", { length: 50 }),
  country: varchar("country", { length: 100 }),
  blockchains: text("blockchains"),
  backedBy: text("backedBy"),
  image: varchar("image", { length: 500 }),
  description: text("description"),
  issuer: varchar("issuer", { length: 255 }),
  responsibleOfficer: varchar("responsibleOfficer", { length: 255 }),
  foundedYear: integer("foundedYear"),
  headquarters: varchar("headquarters", { length: 255 }),
  businessType: text("businessType"),
  entityType: varchar("entityType", { length: 100 }),
  bankingPartners: text("bankingPartners"),
  regulatoryStatus: text("regulatoryStatus"),
  licenseType: text("licenseType"),
  licenseNumber: varchar("licenseNumber", { length: 100 }),
  regulator: varchar("regulator", { length: 255 }),
  licenseStatus: text("licenseStatus"),
  licensingAuthority: varchar("licensingAuthority", { length: 255 }),
  licensingAuthorityWebsite: varchar("licensingAuthorityWebsite", { length: 500 }),
  registrationNumber: varchar("registrationNumber", { length: 100 }),
  registeredAddress: text("registeredAddress"),
  corporateAddress: text("corporateAddress"),
  auditFrequency: text("auditFrequency"),
  auditor: varchar("auditor", { length: 255 }),
  insuranceCoverage: varchar("insuranceCoverage", { length: 255 }),
  redemptionTime: text("redemptionTime"),
  auditUrl: varchar("auditUrl", { length: 500 }),
  website: varchar("website", { length: 500 }),
  whitepaper: varchar("whitepaper", { length: 500 }),
  twitterUrl: varchar("twitterUrl", { length: 500 }),
  linkedinUrl: varchar("linkedinUrl", { length: 500 }),
  telegramUrl: varchar("telegramUrl", { length: 500 }),
  discordUrl: varchar("discordUrl", { length: 500 }),
  githubUrl: varchar("githubUrl", { length: 500 }),
  mediumUrl: varchar("mediumUrl", { length: 500 }),
  sourcesUrls: text("sourcesUrls"),
  contractAddresses: text("contractAddresses"),
  sparkline: text("sparkline"), // JSON array of 7-day price points
  // Records which upstream supplied the most recent price/marketCap update.
  // 'coingecko' | 'defillama' | null. Surfaced on the admin trace endpoint
  // and (optionally) as a small "data via X" badge on the detail page.
  priceSource: varchar("priceSource", { length: 32 }),
  // Reserve composition snapshot (JSON-stringified ReserveSnapshot from
  // shared/reserves.ts). Refreshed by the weekly reserves sync — null when
  // we have no fetcher for this issuer yet. Stored as text to stay
  // consistent with sparkline; queryable enough via PG JSON functions if we
  // ever need it.
  reserves: text("reserves"),
  // Last successful reserves sync for this row, separate from updatedAt
  // (which the fast sync touches every 15min). Surfaced in admin trace.
  reservesSyncedAt: timestamp("reservesSyncedAt"),
  // JSON-stringified ClassifierResult from server/services/classifier.ts.
  // Written by catalogue-sync on every run. Surfaces in /api/admin/catalogue-diff
  // so a human can review and tune classification rules.
  classifierResult: text("classifierResult"),
  // Last time the classifier looked at this row. Used to detect coins that
  // have dropped off both upstream catalogues — flipped to live=0 after a
  // grace window (default 7 days).
  classifierCheckedAt: timestamp("classifierCheckedAt"),
  // Max peg deviation observed in the last 30 days, in basis points. Computed
  // from the sparkline. Used by the classifier to retire coins that have
  // permanently depegged (>10% drift means probably-not-a-stablecoin-anymore).
  pegDeviation30dBps: varchar("pegDeviation30dBps", { length: 32 }),
  live: integer("live").default(1),
  // Last time this row reported meaningful 24h volume (>= the dormancy
  // floor). Stamped by the fast price sync. Used to derive the "dormant"
  // state (has market cap but no real volume for 30+ days). NULL until a
  // qualifying volume is seen — dormancy then falls back to createdAt as
  // the clock start.
  lastVolumeAt: timestamp("lastVolumeAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// ─── Legacy seraStats (no longer written; kept here only so existing prod rows
//     don't crash a drizzle pull. Procedure `stablecoins.getSeraStats` has been
//     replaced by `stablecoins.getOverviewStats` which computes natively from
//     publicStablecoins. Drop the table on the next manual migration cycle.)
export const seraStats = pgTable("seraStats", {
  id: serial("id").primaryKey(),
  region: varchar("region", { length: 50 }).notNull().unique(),
  totalCount: integer("totalCount").notNull(),
  licensed: integer("licensed").notNull(),
  sandbox: integer("sandbox").notNull(),
  unlicensed: integer("unlicensed").notNull(),
  fiat: integer("fiat").notNull(),
  crypto: integer("crypto").notNull(),
  commodity: integer("commodity").notNull(),
  hybrid: integer("hybrid").notNull(),
  marketCap: varchar("marketCap", { length: 50 }).notNull(),
  volume24h: varchar("volume24h", { length: 50 }).notNull(),
  syncedAt: timestamp("syncedAt").defaultNow().notNull(),
});

// ─── Newsletter Subscribers ───────────────────────────────────────────────────
export const newsletterSubscribers = pgTable("newsletterSubscribers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  status: varchar("status", { length: 20 }).default("active"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── Public submissions ──────────────────────────────────────────────────────
//
// Powers the "Add your stablecoin" CTA on /stablecoins and the "Add your
// company" CTA on /fx-directory. Submissions land here with status='pending'
// for manual review before being promoted into publicStablecoins / the
// fx-directory.json companies array. Logos are NOT uploaded — the website
// URL is captured and the existing Logo component (favicons.s2.googleusercontent
// → unavatar fallback) is used at render time.

export const stablecoinSubmissions = pgTable("stablecoinSubmissions", {
  id:                 serial("id").primaryKey(),
  ticker:             text("ticker").notNull(),
  name:               text("name").notNull(),
  website:            text("website").notNull(),
  issuer:             text("issuer"),
  backingType:        text("backingType"),
  peggedTo:           text("peggedTo"),
  chains:             text("chains"),
  contractAddresses:  text("contractAddresses"),
  coingeckoId:        text("coingeckoId"),
  twitter:            text("twitter"),
  linkedin:           text("linkedin"),
  telegram:           text("telegram"),
  description:        text("description"),
  submitterEmail:     text("submitterEmail"),
  submitterName:      text("submitterName"),
  submitterIp:        text("submitterIp"),
  status:             varchar("status", { length: 20 }).default("pending").notNull(),
  reviewNotes:        text("reviewNotes"),
  createdAt:          timestamp("createdAt").defaultNow().notNull(),
  reviewedAt:         timestamp("reviewedAt"),
});

export const companySubmissions = pgTable("companySubmissions", {
  id:                 serial("id").primaryKey(),
  name:               text("name").notNull(),
  website:            text("website").notNull(),
  section:            text("section").notNull(),
  category:           text("category"),
  tagline:            text("tagline"),
  description:        text("description"),
  stage:              text("stage"),
  funding:            text("funding"),
  chains:             text("chains"),
  currencies:         text("currencies"),
  investors:          text("investors"),
  founded:            text("founded"),
  twitter:            text("twitter"),
  linkedin:           text("linkedin"),
  submitterEmail:     text("submitterEmail"),
  submitterName:      text("submitterName"),
  submitterIp:        text("submitterIp"),
  status:             varchar("status", { length: 20 }).default("pending").notNull(),
  reviewNotes:        text("reviewNotes"),
  createdAt:          timestamp("createdAt").defaultNow().notNull(),
  reviewedAt:         timestamp("reviewedAt"),
});

// ─── Coin Events — per-ticker regulatory / milestone timeline ─────────────────
export const coinEvents = pgTable("coinEvents", {
  id:          serial("id").primaryKey(),
  ticker:      varchar("ticker", { length: 50 }).notNull(),
  eventDate:   varchar("eventDate", { length: 20 }).notNull(),  // "YYYY-MM-DD"
  eventType:   varchar("eventType", { length: 40 }).notNull(),  // launch|license|audit|incident|regulatory_action|milestone
  severity:    varchar("severity", { length: 20 }).default("normal"),  // critical|high|normal
  title:       text("title").notNull(),
  description: text("description"),
  sourceUrl:   text("sourceUrl"),
  createdAt:   timestamp("createdAt").defaultNow().notNull(),
});

// ─── User Alerts — server-persisted peg-deviation thresholds ─────────────────
export const userAlerts = pgTable("userAlerts", {
  id:            serial("id").primaryKey(),
  email:         text("email").notNull(),
  ticker:        varchar("ticker", { length: 50 }).notNull(),
  thresholdBps:  integer("thresholdBps").notNull(),
  isActive:      boolean("isActive").default(true),
  lastFiredAt:   timestamp("lastFiredAt"),
  createdAt:     timestamp("createdAt").defaultNow().notNull(),
});

// ─── Stablecoin Price History — daily OHLCV snapshots ─────────────────────────
export const stablecoinPriceHistory = pgTable("stablecoinPriceHistory", {
  id:           serial("id").primaryKey(),
  ticker:       varchar("ticker", { length: 50 }).notNull(),
  date:         varchar("date", { length: 12 }).notNull(),   // "YYYY-MM-DD"
  priceUsd:     varchar("priceUsd", { length: 30 }),
  marketCapUsd: varchar("marketCapUsd", { length: 30 }),
  volume24hUsd: varchar("volume24hUsd", { length: 30 }),
  createdAt:    timestamp("createdAt").defaultNow().notNull(),
});

// ─── Inferred types ───────────────────────────────────────────────────────────
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Article = typeof articles.$inferSelect;
export type InsertArticle = typeof articles.$inferInsert;
export type GlossaryTerm = typeof glossaryTerms.$inferSelect;
export type InsertGlossaryTerm = typeof glossaryTerms.$inferInsert;
export type KnowledgeArticle = typeof knowledgeArticles.$inferSelect;
export type InsertKnowledgeArticle = typeof knowledgeArticles.$inferInsert;
export type PublicStablecoin = typeof publicStablecoins.$inferSelect;
export type InsertPublicStablecoin = typeof publicStablecoins.$inferInsert;
export type StablecoinSubmission = typeof stablecoinSubmissions.$inferSelect;
export type InsertStablecoinSubmission = typeof stablecoinSubmissions.$inferInsert;
export type CompanySubmission = typeof companySubmissions.$inferSelect;
export type InsertCompanySubmission = typeof companySubmissions.$inferInsert;

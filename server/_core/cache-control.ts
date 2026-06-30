import type { RequestHandler } from "express";

const READ_ONLY_CACHE = "public, max-age=60, stale-while-revalidate=300";
const VOICES_CACHE = "public, max-age=300, stale-while-revalidate=3600";
const PRIVATE_NO_STORE = "private, no-store";
const NO_STORE = "no-store";

const READ_ONLY_PROCEDURES = new Set<string>([
  "stablecoins.getPrices",
  "stablecoins.getAll",
  "stablecoins.marketData",
  "stablecoins.getCoinImages",
  "stablecoins.getPriceHistory",
  "stablecoins.getByTicker",
  "stablecoins.getBySlug",
  "stablecoins.detail",
  "stablecoins.history",
  "stablecoins.getArbitrageOpportunities",
  "stablecoins.getYields",
  "stablecoins.getSparklines",
  "stablecoins.getDetails",
  "stablecoins.getOverviewStats",
  "stablecoins.getReserves",
  "stablecoins.reservesLeaderboard",
  "stablecoins.safetyRanked",
  "stablecoins.safetyLeaderboard",
  "stablecoins.getBitqueryData",
  "stablecoins.getSparklineBatch",
  "stablecoins.getTotalMcapSparkline",
  "marketContext.getAll",
  "issuanceFlow.getAll",
  "coinEvents.getByTicker",
  "movers.getAll",
  "drama.getCurrent",
  "articles.getAll",
  "articles.getFeatured",
  "articles.getList",
  "articles.getBySlug",
  "indices.getAll",
  "corridors.getAll",
  "glossary.getAll",
  "glossary.getBySlug",
  "glossary.getRelated",
  "learn.getAll",
  "learn.getBySlug",
  "databank.getAll",
  "databank.getBySlug",
  "research.getAll",
  "research.getBySlug",
]);

const PRIVATE_PROCEDURES = new Set<string>(["auth.me"]);

function extractProcedureName(url: string): string | null {
  const match = url.match(/^\/api\/trpc\/([^?]+)/);
  if (!match) return null;
  return match[1].split(",")[0];
}

export const tRPCCacheControl: RequestHandler = (req, res, next) => {
  if (req.method !== "GET") {
    res.setHeader("Cache-Control", NO_STORE);
    return next();
  }

  const procedure = extractProcedureName(req.originalUrl || req.url);
  if (!procedure) {
    return next();
  }

  if (PRIVATE_PROCEDURES.has(procedure)) {
    res.setHeader("Cache-Control", PRIVATE_NO_STORE);
  } else if (procedure === "voices.getTop") {
    res.setHeader("Cache-Control", VOICES_CACHE);
  } else if (READ_ONLY_PROCEDURES.has(procedure)) {
    res.setHeader("Cache-Control", READ_ONLY_CACHE);
  } else {
    res.setHeader("Cache-Control", NO_STORE);
  }

  next();
};

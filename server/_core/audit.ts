/**
 * One-shot completeness audit for the publicStablecoins table.
 *
 * Surfaced at /api/admin/audit. Returns a JSON report with:
 *   - total / live / dead row counts
 *   - per-field coverage (how many rows have each critical field populated)
 *   - per-source breakdown of priceSource (coingecko / defillama / null)
 *   - reserves snapshot coverage
 *   - sample lists of coins missing each critical field (top 25)
 *   - stale-data alerts (coins not updated in >2h)
 *
 * No auth. Reads only. Safe to expose publicly because every field shown is
 * already public on the directory.
 */

import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { sql } from 'drizzle-orm';

// Fields we expect to have populated for a "complete" stablecoin entry. The
// criticality column drives the report's "missing critical fields" section.
const TRACKED_FIELDS: Array<{ name: keyof typeof publicStablecoins; critical: boolean }> = [
  { name: 'name', critical: true },
  { name: 'ticker', critical: true },
  { name: 'coingeckoId', critical: false },
  { name: 'defillamaId', critical: false },
  { name: 'price', critical: true },
  { name: 'marketCap', critical: true },
  { name: 'circulatingSupply', critical: false },
  { name: 'totalSupply', critical: false },
  { name: 'backingType', critical: true },
  { name: 'pegCurrency', critical: true },
  { name: 'blockchains', critical: true },
  { name: 'backedBy', critical: false },
  { name: 'image', critical: true },
  { name: 'description', critical: false },
  { name: 'issuer', critical: true },
  { name: 'foundedYear', critical: false },
  { name: 'headquarters', critical: false },
  { name: 'entityType', critical: false },
  { name: 'bankingPartners', critical: false },
  { name: 'regulatoryStatus', critical: true },
  { name: 'licenseType', critical: false },
  { name: 'licenseNumber', critical: false },
  { name: 'regulator', critical: false },
  { name: 'licensingAuthority', critical: false },
  { name: 'auditor', critical: false },
  { name: 'auditFrequency', critical: false },
  { name: 'auditUrl', critical: false },
  { name: 'website', critical: true },
  { name: 'whitepaper', critical: false },
  { name: 'twitterUrl', critical: false },
  { name: 'contractAddresses', critical: true },
  { name: 'sparkline', critical: false },
  { name: 'priceSource', critical: true },
  { name: 'reserves', critical: false }, // Critical only for top issuers
] as const;

type FieldCoverage = {
  field: string;
  populated: number;
  missing: number;
  pctPopulated: number;
  critical: boolean;
};

export type StablecoinAuditReport = {
  generatedAt: string;
  totalRows: number;
  liveRows: number;
  deadRows: number;
  coverage: FieldCoverage[];
  priceSourceBreakdown: Record<string, number>;
  reservesCoverage: {
    coinsWithSnapshots: number;
    expectedCoverage: string[];
    actualCoverage: Array<{ ticker: string; confidence: string; asOf: string | null }>;
  };
  freshness: {
    updatedWithin15min: number;
    updatedWithin1h: number;
    updatedWithin24h: number;
    stalerThan24h: number;
    stalerThan7d: number;
  };
  missingCritical: Array<{
    ticker: string;
    name: string;
    missing: string[];
  }>;
  noPriceSource: string[]; // tickers with no coingecko/defillama match
  duplicateTickers: Array<{ ticker: string; count: number }>;
};

const EXPECTED_RESERVES = ['USDS', 'TUSD', 'USDC', 'EURC', 'USDT'];

export async function runStablecoinAudit(): Promise<StablecoinAuditReport> {
  const db = getDb();
  if (!db) {
    throw new Error('Database not available');
  }

  // Pull only the columns we need so the response stays small. We're going to
  // post-process in JS — ~600 rows is well under the working set this can
  // handle.
  const rows = await db
    .select({
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      live: publicStablecoins.live,
      updatedAt: publicStablecoins.updatedAt,
      priceSource: publicStablecoins.priceSource,
      reserves: publicStablecoins.reserves,
      // Tracked fields — read everything once so the per-field tally below
      // is a simple `row[field] != null` check.
      price: publicStablecoins.price,
      marketCap: publicStablecoins.marketCap,
      circulatingSupply: publicStablecoins.circulatingSupply,
      totalSupply: publicStablecoins.totalSupply,
      coingeckoId: publicStablecoins.coingeckoId,
      defillamaId: publicStablecoins.defillamaId,
      backingType: publicStablecoins.backingType,
      pegCurrency: publicStablecoins.pegCurrency,
      blockchains: publicStablecoins.blockchains,
      backedBy: publicStablecoins.backedBy,
      image: publicStablecoins.image,
      description: publicStablecoins.description,
      issuer: publicStablecoins.issuer,
      foundedYear: publicStablecoins.foundedYear,
      headquarters: publicStablecoins.headquarters,
      entityType: publicStablecoins.entityType,
      bankingPartners: publicStablecoins.bankingPartners,
      regulatoryStatus: publicStablecoins.regulatoryStatus,
      licenseType: publicStablecoins.licenseType,
      licenseNumber: publicStablecoins.licenseNumber,
      regulator: publicStablecoins.regulator,
      licensingAuthority: publicStablecoins.licensingAuthority,
      auditor: publicStablecoins.auditor,
      auditFrequency: publicStablecoins.auditFrequency,
      auditUrl: publicStablecoins.auditUrl,
      website: publicStablecoins.website,
      whitepaper: publicStablecoins.whitepaper,
      twitterUrl: publicStablecoins.twitterUrl,
      contractAddresses: publicStablecoins.contractAddresses,
      sparkline: publicStablecoins.sparkline,
    })
    .from(publicStablecoins);

  const liveRows = rows.filter(r => r.live === 1);
  const deadRows = rows.length - liveRows.length;

  // ── Per-field coverage tally ──────────────────────────────────────────
  // Operates on live rows only — dead/hidden coins shouldn't drag down the
  // numbers we report to the user.
  const coverage: FieldCoverage[] = TRACKED_FIELDS.map(({ name, critical }) => {
    const populated = liveRows.filter(r => {
      const v = (r as Record<string, unknown>)[name as string];
      if (v === null || v === undefined) return false;
      if (typeof v === 'string' && v.trim() === '') return false;
      return true;
    }).length;
    return {
      field: String(name),
      populated,
      missing: liveRows.length - populated,
      pctPopulated: liveRows.length > 0 ? Math.round((populated / liveRows.length) * 1000) / 10 : 0,
      critical,
    };
  });

  // ── priceSource breakdown ─────────────────────────────────────────────
  const priceSourceBreakdown: Record<string, number> = {};
  for (const r of liveRows) {
    const key = r.priceSource || 'NONE';
    priceSourceBreakdown[key] = (priceSourceBreakdown[key] ?? 0) + 1;
  }

  // ── Reserves coverage ─────────────────────────────────────────────────
  const reservesCoverage = liveRows
    .filter(r => !!r.reserves)
    .map(r => {
      try {
        const parsed = JSON.parse(r.reserves as string);
        return {
          ticker: r.ticker,
          confidence: parsed.confidence ?? 'unknown',
          asOf: parsed.asOf ?? null,
        };
      } catch {
        return { ticker: r.ticker, confidence: 'parse-error', asOf: null };
      }
    });

  // ── Freshness buckets ─────────────────────────────────────────────────
  const now = Date.now();
  const freshness = {
    updatedWithin15min: 0,
    updatedWithin1h: 0,
    updatedWithin24h: 0,
    stalerThan24h: 0,
    stalerThan7d: 0,
  };
  for (const r of liveRows) {
    if (!r.updatedAt) {
      freshness.stalerThan7d++;
      continue;
    }
    const ageMs = now - new Date(r.updatedAt as unknown as string | Date).getTime();
    if (ageMs < 15 * 60_000)        freshness.updatedWithin15min++;
    else if (ageMs < 60 * 60_000)   freshness.updatedWithin1h++;
    else if (ageMs < 24 * 3600_000) freshness.updatedWithin24h++;
    else if (ageMs < 7 * 86400_000) freshness.stalerThan24h++;
    else                            freshness.stalerThan7d++;
  }

  // ── Coins missing one or more critical fields ─────────────────────────
  const criticalFields = TRACKED_FIELDS.filter(f => f.critical).map(f => String(f.name));
  const missingCritical: StablecoinAuditReport['missingCritical'] = [];
  for (const r of liveRows) {
    const missing: string[] = [];
    for (const field of criticalFields) {
      const v = (r as Record<string, unknown>)[field];
      if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) {
        missing.push(field);
      }
    }
    if (missing.length > 0) {
      missingCritical.push({ ticker: r.ticker, name: r.name, missing });
    }
  }
  // Sort by number of missing fields descending so the worst offenders rank.
  missingCritical.sort((a, b) => b.missing.length - a.missing.length);

  // ── No price source attached ──────────────────────────────────────────
  const noPriceSource = liveRows
    .filter(r => !r.priceSource)
    .map(r => r.ticker)
    .sort();

  // ── Duplicate tickers (a sanity check on the ticker uniqueness) ───────
  const tickerCounts = new Map<string, number>();
  for (const r of liveRows) {
    tickerCounts.set(r.ticker, (tickerCounts.get(r.ticker) ?? 0) + 1);
  }
  const duplicateTickers = Array.from(tickerCounts.entries())
    .filter(([, c]) => c > 1)
    .map(([ticker, count]) => ({ ticker, count }));

  return {
    generatedAt: new Date().toISOString(),
    totalRows: rows.length,
    liveRows: liveRows.length,
    deadRows,
    coverage,
    priceSourceBreakdown,
    reservesCoverage: {
      coinsWithSnapshots: reservesCoverage.length,
      expectedCoverage: EXPECTED_RESERVES,
      actualCoverage: reservesCoverage,
    },
    freshness,
    missingCritical: missingCritical.slice(0, 50), // Top 50 worst offenders
    noPriceSource,
    duplicateTickers,
  };
}

// Compact ticker-list export. Useful for cross-referencing against external
// directories — e.g. you can curl this once and diff against a CoinGecko
// stablecoins list to find coins we're missing entirely.
export async function getLiveTickers(): Promise<string[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({ ticker: publicStablecoins.ticker })
    .from(publicStablecoins)
    .where(sql`${publicStablecoins.live} = 1`)
    .orderBy(publicStablecoins.ticker);
  return rows.map(r => r.ticker);
}

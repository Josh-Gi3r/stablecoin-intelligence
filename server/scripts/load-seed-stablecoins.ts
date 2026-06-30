/**
 * Seed loader — imports shared/seed/stablecoins-seed.json (516 verified
 * stablecoins) into publicStablecoins.
 *
 * Idempotent: for each seed row we look up an existing publicStablecoins row
 * by coingeckoId (preferred), defillamaId, then ticker. If found we UPDATE
 * the minimum stable fields and never touch admin-curated columns (image,
 * issuer profile, regulatory). If not found we INSERT a new row tagged
 * with id="seed-<ticker>-<short-hash>".
 *
 * Safe to run repeatedly. The fast market-data sync still owns refresh of
 * live price/mcap/volume; the seed only provides backfill for the long tail
 * the classifier-disabled catalogue-sync wouldn't have added.
 */

import { readFile } from "fs/promises";
import { resolve } from "path";
import { randomUUID } from "crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { publicStablecoins } from "../../drizzle/schema";
import {
  checkPatternExclusion,
  checkBackingTypeExclusion,
} from "../../shared/stablecoin-pattern-exclusions";
import { STABLECOIN_OVERRIDES } from "../../shared/stablecoin-overrides";

type SeedChain = { chain: string; circulating_native: number };
type SeedCoin = {
  symbol: string;
  name: string;
  peg?: string;
  backing_type?: string;
  market_cap_usd?: number | null;
  price_usd?: number | null;
  volume_24h_usd?: number | null;
  cg_id?: string | null;
  cg_url?: string | null;
  llama_id?: string | null;
  llama_url?: string | null;
  chains?: SeedChain[];
  issuer?: string | null;
  issuer_jurisdiction?: string | null;
  attestation_url?: string | null;
  is_mica?: boolean | null;
  // Verified contract addresses keyed by chain name → on-chain address.
  // For manually-curated adds not on CoinGecko (the fast-sync can't backfill
  // these). Maps to the `contractAddresses` JSON column. Never guessed —
  // sourced from issuer docs / block explorers.
  contracts?: Record<string, string> | null;
  // Regulator / license string (e.g. "CBUAE-approved", "NYDFS Trust").
  regulatory_status?: string | null;
};

type SeedFile = {
  meta: { generated_at: string; count_total: number };
  stablecoins: SeedCoin[];
};

export type SeedLoadResult = {
  inserted: number;
  updated: number;
  skipped: number;
  excludedByPattern: number;
  excludedByOverride: number;
  errors: number;
  total: number;
  durationMs: number;
};

const SEED_REL_PATH = "shared/seed/stablecoins-seed.json";

function asNumString(n: number | null | undefined): string | undefined {
  if (n == null) return undefined;
  if (!Number.isFinite(n)) return undefined;
  return String(n);
}

function shortHash(input: string): string {
  // Cheap deterministic 8-char hash so re-runs reuse the same seed id.
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h).toString(36).slice(0, 8).padStart(8, "0");
}

export async function loadSeedStablecoins(
  options?: { dryRun?: boolean; logEvery?: number },
): Promise<SeedLoadResult> {
  const startedAt = Date.now();
  const dryRun = options?.dryRun ?? false;
  const logEvery = options?.logEvery ?? 50;

  const db = getDb();
  if (!db) throw new Error("[seed-loader] database not available");

  const path = resolve(process.cwd(), SEED_REL_PATH);
  const raw = await readFile(path, "utf-8");
  const file = JSON.parse(raw) as SeedFile;
  if (!file?.stablecoins || !Array.isArray(file.stablecoins)) {
    throw new Error("[seed-loader] seed JSON missing 'stablecoins' array");
  }

  console.log(
    `[seed-loader] loaded ${file.stablecoins.length} seed coins from ${SEED_REL_PATH}` +
      (dryRun ? " (dry-run)" : ""),
  );

  const result: SeedLoadResult = {
    inserted: 0,
    updated: 0,
    skipped: 0,
    excludedByPattern: 0,
    excludedByOverride: 0,
    errors: 0,
    total: file.stablecoins.length,
    durationMs: 0,
  };

  for (let i = 0; i < file.stablecoins.length; i++) {
    const coin = file.stablecoins[i];
    if (!coin?.symbol) {
      result.skipped++;
      continue;
    }
    const ticker = coin.symbol.toUpperCase().trim();
    if (!ticker) {
      result.skipped++;
      continue;
    }

    // Skip bridged / wrapped / commodity / synthetic variants — these are
    // not separate stablecoins. The seed JSON had 200+ "Bridged USDT"
    // entries we should never have surfaced.
    const patternReject =
      checkPatternExclusion(coin.name, ticker) ??
      checkBackingTypeExclusion(coin.backing_type);
    if (patternReject) {
      result.excludedByPattern++;
      continue;
    }
    const override = STABLECOIN_OVERRIDES[ticker];
    if (override && override.accept === false) {
      result.excludedByOverride++;
      continue;
    }

    try {
      // Locate existing row: prefer coingeckoId, then defillamaId, then ticker.
      const existing = await db.execute<any>(sql`
        SELECT id, image, issuer, "contractAddresses", "regulatoryStatus", country
        FROM "publicStablecoins"
        WHERE
          (${coin.cg_id ?? null}::text IS NOT NULL AND "coingeckoId" = ${coin.cg_id ?? null})
          OR
          (${coin.llama_id ?? null}::text IS NOT NULL AND "defillamaId" = ${coin.llama_id ?? null})
          OR
          (UPPER("ticker") = ${ticker})
        ORDER BY
          CASE
            WHEN "coingeckoId" = ${coin.cg_id ?? null} THEN 1
            WHEN "defillamaId" = ${coin.llama_id ?? null} THEN 2
            ELSE 3
          END
        LIMIT 1
      `);
      // postgres.js `db.execute()` returns a bare array (rows directly),
      // NOT a { rows: [...] } object. The previous `existing.rows?.[0]`
      // was therefore ALWAYS undefined → every coin was treated as new and
      // re-INSERTED on each run, defeating the documented idempotency and
      // spraying duplicate rows (a contributor to the recurring duplicate /
      // inflated-count churn). Handle both shapes defensively.
      const existingRow: any = Array.isArray(existing)
        ? existing[0]
        : (existing as any).rows?.[0];

      const blockchains = JSON.stringify(
        (coin.chains ?? [])
          .map((c) => c?.chain)
          .filter((c): c is string => Boolean(c)),
      );

      const contractAddresses =
        coin.contracts && Object.keys(coin.contracts).length > 0
          ? JSON.stringify(coin.contracts)
          : null;

      const baseFields: Record<string, any> = {
        name: coin.name || ticker,
        ticker,
        coingeckoId: coin.cg_id || null,
        defillamaId: coin.llama_id || null,
        pegCurrency: coin.peg || null,
        backingType: coin.backing_type || null,
        price: asNumString(coin.price_usd) ?? null,
        marketCap: asNumString(coin.market_cap_usd) ?? null,
        volume24h: asNumString(coin.volume_24h_usd) ?? null,
        blockchains,
        contractAddresses,
        regulatoryStatus: coin.regulatory_status || null,
        country: coin.issuer_jurisdiction || null,
        issuer: coin.issuer || null,
        auditUrl: coin.attestation_url || null,
        live: 1,
        updatedAt: new Date(),
      };

      if (existingRow) {
        // UPDATE existing — never overwrite admin-curated columns. We only
        // fill missing fields and refresh the volatile ones (price/mcap/vol).
        const patch: Record<string, any> = {
          price: baseFields.price,
          marketCap: baseFields.marketCap,
          volume24h: baseFields.volume24h,
          updatedAt: new Date(),
          live: 1,
        };
        if (!existingRow.image && coin.cg_id) {
          // Don't backfill image from seed — we don't have logo URLs here.
          // Slow CG sync will fill it from CG /coins/{id}.
        }
        if (!existingRow.issuer && coin.issuer) patch.issuer = coin.issuer;
        if (baseFields.coingeckoId) patch.coingeckoId = baseFields.coingeckoId;
        if (baseFields.defillamaId) patch.defillamaId = baseFields.defillamaId;
        if (baseFields.pegCurrency) patch.pegCurrency = baseFields.pegCurrency;
        if (baseFields.backingType) patch.backingType = baseFields.backingType;
        if (baseFields.blockchains && baseFields.blockchains !== "[]") {
          patch.blockchains = baseFields.blockchains;
        }
        if (coin.attestation_url) patch.auditUrl = coin.attestation_url;
        // Fill-if-missing for the manual-curation fields — never clobber an
        // existing admin-curated value.
        if (!existingRow.contractAddresses && baseFields.contractAddresses) {
          patch.contractAddresses = baseFields.contractAddresses;
        }
        if (!existingRow.regulatoryStatus && baseFields.regulatoryStatus) {
          patch.regulatoryStatus = baseFields.regulatoryStatus;
        }
        if (!existingRow.country && baseFields.country) {
          patch.country = baseFields.country;
        }

        if (!dryRun) {
          await db
            .update(publicStablecoins)
            .set(patch)
            .where(eq(publicStablecoins.id, existingRow.id));
        }
        result.updated++;
      } else {
        // INSERT new row.
        const idKey = `seed-${ticker.toLowerCase()}-${shortHash(
          coin.cg_id || coin.llama_id || `${ticker}-${randomUUID()}`,
        )}`;
        if (!dryRun) {
          await db.insert(publicStablecoins).values({
            id: idKey,
            ...baseFields,
            createdAt: new Date(),
          } as any);
        }
        result.inserted++;
      }
    } catch (err) {
      result.errors++;
      console.warn(
        `[seed-loader] error on ${ticker} (${coin.cg_id ?? "no-cg"}):`,
        err instanceof Error ? err.message : err,
      );
    }

    if ((i + 1) % logEvery === 0) {
      console.log(
        `[seed-loader] progress ${i + 1}/${file.stablecoins.length} ` +
          `(inserted=${result.inserted}, updated=${result.updated}, errors=${result.errors})`,
      );
    }
  }

  result.durationMs = Date.now() - startedAt;
  console.log(
    `[seed-loader] done in ${result.durationMs}ms — ` +
      `inserted=${result.inserted} updated=${result.updated} ` +
      `skipped=${result.skipped} excluded-pattern=${result.excludedByPattern} ` +
      `excluded-override=${result.excludedByOverride} errors=${result.errors}`,
  );
  return result;
}

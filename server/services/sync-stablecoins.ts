/**
 * Market data sync. Pulls fresh price / market-cap / volume / supply numbers
 * from CoinGecko (primary) and DeFiLlama (secondary) into the publicStablecoins
 * DB table. Runs on a schedule from startMarketDataScheduler.
 *
 *   PRIMARY:    CoinGecko keyless /coins/markets?category=stablecoins
 *               — full catalogue per call, ~600+ coins, sparkline included.
 *   SECONDARY:  DeFiLlama /stablecoins?includePrices=true
 *               — fills price + mcap for the long tail CoinGecko doesn't list,
 *                 fills per-chain mcap breakdown always.
 *
 * History: this used to be upstream-primary, but the upstream `dev-app.example.com/api/v1`
 * was never a public market data API — it was a Next.js dApp behind Privy
 * auth. No real data was returned from it after May. The upstream product runs on
 * the same CoinGecko + DeFiLlama stack we use here.
 */

import {
  fetchCoinGeckoStablecoinCatalogue,
  type CoinGeckoMarketData,
} from './coingecko';
import { fetchDefillamaStablecoins, type DefillamaStablecoin } from './defillama';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { DORMANCY_VOLUME_FLOOR_USD } from '../../shared/stablecoin-dormancy';
import { eq, and, isNotNull, isNull, or, sql } from 'drizzle-orm';

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Sync status (for /api/admin/sync-status) ────────────────────────────────
// Updated on every syncStablecoinMarketData run. Lets the admin / a healthcheck
// confirm which upstream the last run actually got data from.
export type SyncStatus = {
  lastRunAt: string | null;
  coingeckoOk: boolean;
  coingeckoCount: number;
  coingeckoError: string | null;
  defillamaOk: boolean;
  defillamaCount: number;
  defillamaError: string | null;
  updated: number;
  failed: number;
  skipped: number;
  durationMs: number;
  // Per-source attribution from the last sync run.
  coinsFromCoingecko: number;
  coinsFromDefillama: number;
  coinsWithNoSource: number;
  // First 10 CoinGecko tickers — a sanity-check that the API actually answered.
  coingeckoTickerSample: string[];
};

const _syncStatus: SyncStatus = {
  lastRunAt: null,
  coingeckoOk: false,
  coingeckoCount: 0,
  coingeckoError: null,
  defillamaOk: false,
  defillamaCount: 0,
  defillamaError: null,
  updated: 0,
  failed: 0,
  skipped: 0,
  durationMs: 0,
  coinsFromCoingecko: 0,
  coinsFromDefillama: 0,
  coinsWithNoSource: 0,
  coingeckoTickerSample: [],
};

export function getSyncStatus(): SyncStatus {
  return { ..._syncStatus };
}

// Comprehensive currency → continent mapping (used when discovering new coins
// from CoinGecko that don't yet have continent populated in our DB).
function getContinentFromCurrency(currency: string): string | null {
  const map: Record<string, string> = {
    // North America
    USD: 'North America', CAD: 'North America',
    // Europe
    EUR: 'Europe', GBP: 'Europe', CHF: 'Europe', SEK: 'Europe',
    NOK: 'Europe', DKK: 'Europe', PLN: 'Europe', CZK: 'Europe',
    HUF: 'Europe', RON: 'Europe', HRK: 'Europe', BGN: 'Europe',
    ISK: 'Europe', TRY: 'Europe',
    // Asia
    JPY: 'Asia', CNY: 'Asia', CNH: 'Asia', SGD: 'Asia', KRW: 'Asia',
    HKD: 'Asia', TWD: 'Asia', THB: 'Asia', IDR: 'Asia', MYR: 'Asia',
    PHP: 'Asia', VND: 'Asia', INR: 'Asia', PKR: 'Asia', BDT: 'Asia',
    LKR: 'Asia', NPR: 'Asia', MMK: 'Asia', KHR: 'Asia', LAK: 'Asia',
    MNT: 'Asia', KZT: 'Asia', UZS: 'Asia', AZN: 'Asia', GEL: 'Asia',
    AMD: 'Asia', TJS: 'Asia', TMT: 'Asia', KGS: 'Asia',
    // Middle East
    AED: 'Asia', SAR: 'Asia', QAR: 'Asia', KWD: 'Asia', BHD: 'Asia',
    OMR: 'Asia', JOD: 'Asia', ILS: 'Asia', IRR: 'Asia', IQD: 'Asia',
    // Oceania
    AUD: 'Oceania', NZD: 'Oceania', FJD: 'Oceania', PGK: 'Oceania',
    // Latin America
    BRL: 'LatAM', MXN: 'LatAM', ARS: 'LatAM', CLP: 'LatAM',
    COP: 'LatAM', PEN: 'LatAM', UYU: 'LatAM', PYG: 'LatAM',
    BOB: 'LatAM', VES: 'LatAM', GTQ: 'LatAM', HNL: 'LatAM',
    NIO: 'LatAM', CRC: 'LatAM', DOP: 'LatAM', JMD: 'LatAM',
    // Africa
    ZAR: 'Africa', NGN: 'Africa', KES: 'Africa', GHS: 'Africa',
    EGP: 'Africa', MAD: 'Africa', TND: 'Africa', ETB: 'Africa',
    TZS: 'Africa', UGX: 'Africa', RWF: 'Africa', MZN: 'Africa',
    XOF: 'Africa', XAF: 'Africa', AOA: 'Africa', ZMW: 'Africa',
  };
  return map[currency.toUpperCase()] ?? null;
}

// Guard against obviously corrupt volume24h values (USDT $99.98 etc.). Tail
// coins legitimately have low volume so we only reject "absurdly low for a
// top stablecoin." Threshold: < $10k volume for a coin with > $100M mcap.
function isVolumePlausible(volumeUsd: number | null, marketCapUsd: number | null): boolean {
  if (volumeUsd == null) return true; // null is "no data", that's fine
  if (!Number.isFinite(volumeUsd) || volumeUsd < 0) return false;
  if (marketCapUsd != null && marketCapUsd > 100_000_000 && volumeUsd < 10_000) {
    return false;
  }
  return true;
}

// ─── FAST SYNC ────────────────────────────────────────────────────────────────
// Runs every 15 minutes (see scheduler).
// Updates ONLY market-data columns:
//   price, marketCap, volume24h, change24h, priceChange24h,
//   circulatingSupply, totalSupply, sparkline, priceSource
// NEVER touches: image, blockchains, contractAddresses, description,
//                issuer, website, social links, regulatory fields, etc.
//                (Those live behind the slow sync.)

export async function syncStablecoinMarketData() {
  const logPrefix = '[MarketDataSync]';
  console.log(`${logPrefix} Starting fast sync (CoinGecko primary + DeFiLlama fallback)...`);
  const startedAt = Date.now();

  try {
    const db = getDb();
    if (!db) throw new Error('Database not available');

    const dbStablecoins = await db
      .select({
        id: publicStablecoins.id,
        ticker: publicStablecoins.ticker,
        name: publicStablecoins.name,
        image: publicStablecoins.image,
        pegCurrency: publicStablecoins.pegCurrency,
        continent: publicStablecoins.continent,
        coingeckoId: publicStablecoins.coingeckoId,
        price: publicStablecoins.price,
      })
      .from(publicStablecoins)
      .where(eq(publicStablecoins.live, 1));

    if (dbStablecoins.length === 0) {
      console.warn(`${logPrefix} No live stablecoins found.`);
      return { updated: 0, failed: 0, skipped: 0 };
    }

    console.log(`${logPrefix} Found ${dbStablecoins.length} live stablecoins in DB`);

    // ── Fetch CoinGecko (primary) ─────────────────────────────────────────
    let cgData: CoinGeckoMarketData[] = [];
    let cgOk = false;
    let cgError: string | null = null;
    try {
      cgData = await fetchCoinGeckoStablecoinCatalogue();
      cgOk = true;
      console.log(`${logPrefix} CoinGecko returned ${cgData.length} stablecoins`);
    } catch (err) {
      cgError = err instanceof Error ? err.message : String(err);
      console.warn(`${logPrefix} CoinGecko fetch failed (${cgError}). Will rely on DefiLlama only.`);
    }

    // Index CoinGecko by coingecko-id (always safe) AND uppercase ticker
    // (only when the ticker uniquely identifies a coin — see ambiguity drop
    // below). Without the ambiguity check, rows missing coingeckoId would
    // all get the first-seen CG coin per ticker, causing USDS, USD1, MIM,
    // DAI variants etc. to inherit the wrong parent mcap. See [Bug 1].
    const cgById = new Map(cgData.map(c => [c.id, c]));
    const cgByTicker = new Map<string, CoinGeckoMarketData>();
    const cgTickerCounts = new Map<string, number>();
    for (const c of cgData) {
      const t = (c.symbol || '').toUpperCase();
      if (!t) continue;
      cgTickerCounts.set(t, (cgTickerCounts.get(t) || 0) + 1);
      if (!cgByTicker.has(t)) cgByTicker.set(t, c);
    }
    // Drop any ticker that maps to >1 CoinGecko entry. Ticker-only fallback
    // is unsafe for these — we cannot tell which CG coin the DB row belongs
    // to. Such rows are skipped this cycle; catalogue-sync.ts will backfill
    // coingeckoId on its next run.
    let cgAmbiguousDropped = 0;
    for (const [t, count] of cgTickerCounts) {
      if (count > 1) {
        cgByTicker.delete(t);
        cgAmbiguousDropped++;
      }
    }
    if (cgAmbiguousDropped > 0) {
      console.log(`${logPrefix} dropped ${cgAmbiguousDropped} ambiguous CG ticker(s) from ticker-fallback map`);
    }

    // ── Fetch DeFiLlama (secondary) ───────────────────────────────────────
    let llamaData: DefillamaStablecoin[] = [];
    let llamaOk = false;
    let llamaError: string | null = null;
    try {
      llamaData = await fetchDefillamaStablecoins();
      llamaOk = true;
      console.log(`${logPrefix} DeFiLlama returned ${llamaData.length} stablecoins`);
    } catch (err) {
      llamaError = err instanceof Error ? err.message : String(err);
      console.warn(`${logPrefix} DeFiLlama fetch failed (${llamaError}).`);
    }

    // Same ambiguity-aware indexing for DeFiLlama. See [Bug 1] above.
    const llamaByGecko = new Map<string, DefillamaStablecoin>();
    const llamaByTicker = new Map<string, DefillamaStablecoin>();
    const llamaTickerCounts = new Map<string, number>();
    for (const c of llamaData) {
      if (c.gecko_id) llamaByGecko.set(c.gecko_id, c);
      const t = (c.symbol || '').toUpperCase();
      if (!t) continue;
      llamaTickerCounts.set(t, (llamaTickerCounts.get(t) || 0) + 1);
      if (!llamaByTicker.has(t)) llamaByTicker.set(t, c);
    }
    let llamaAmbiguousDropped = 0;
    for (const [t, count] of llamaTickerCounts) {
      if (count > 1) {
        llamaByTicker.delete(t);
        llamaAmbiguousDropped++;
      }
    }
    if (llamaAmbiguousDropped > 0) {
      console.log(`${logPrefix} dropped ${llamaAmbiguousDropped} ambiguous DefiLlama ticker(s) from ticker-fallback map`);
    }

    if (!cgOk && !llamaOk) {
      console.error(`${logPrefix} Both upstreams failed — aborting this run.`);
      _syncStatus.lastRunAt = new Date().toISOString();
      _syncStatus.coingeckoOk = false;
      _syncStatus.coingeckoError = cgError;
      _syncStatus.defillamaOk = false;
      _syncStatus.defillamaError = llamaError;
      _syncStatus.durationMs = Date.now() - startedAt;
      return { updated: 0, failed: 0, skipped: dbStablecoins.length };
    }

    // ── New-coin discovery is now gated by the classifier ────────────────
    // Previously this block inserted any CoinGecko stablecoin we didn't
    // already have, with no curation gate. Result: 196 zombie rows with no
    // upstream match, fake "live=1" coins from random testnet tokens, and
    // wholesale catalogue bloat. Phase 1 of the rebuild replaces this loop
    // with `catalogue-sync.ts`, which runs the classifier against each
    // candidate and only inserts when accept criteria are met (peg currency,
    // 1:1 backing, market cap floor, peg-deviation history).

    // ── Update existing rows ──────────────────────────────────────────────
    const results = { updated: 0, failed: 0, skipped: 0 };
    let fromCg = 0;
    let fromLlama = 0;
    let noSource = 0;

    for (const row of dbStablecoins) {
      try {
        const updateData: Record<string, any> = { updatedAt: new Date() };
        let priceSource: 'coingecko' | 'defillama' | null = null;

        // Primary: CoinGecko (lookup by coingeckoId, fallback to ticker).
        const cgCoin =
          (row.coingeckoId ? cgById.get(row.coingeckoId) : undefined) ??
          cgByTicker.get(row.ticker.toUpperCase());
        if (cgCoin) {
          fromCg++;
          priceSource = 'coingecko';
          if (cgCoin.current_price != null) updateData.price = String(cgCoin.current_price);
          if (cgCoin.market_cap != null) updateData.marketCap = String(cgCoin.market_cap);
          if (isVolumePlausible(cgCoin.total_volume, cgCoin.market_cap)) {
            if (cgCoin.total_volume != null) updateData.volume24h = String(cgCoin.total_volume);
          }
          if (cgCoin.circulating_supply != null) updateData.circulatingSupply = String(cgCoin.circulating_supply);
          updateData.totalSupply = cgCoin.total_supply != null ? String(cgCoin.total_supply) : null;
          if (cgCoin.price_change_24h != null) updateData.priceChange24h = String(cgCoin.price_change_24h);
          if (cgCoin.price_change_percentage_24h != null) {
            updateData.change24h = String(cgCoin.price_change_percentage_24h);
          }
          if (cgCoin.sparkline_in_7d?.price) {
            updateData.sparkline = JSON.stringify(cgCoin.sparkline_in_7d.price);
          }
          // Backfill coingeckoId if it was missing on this row.
          if (!row.coingeckoId && cgCoin.id) updateData.coingeckoId = cgCoin.id;
          // Only fill name/image if currently missing.
          if ((!row.name || row.name === 'UNKNOWN') && cgCoin.name) updateData.name = cgCoin.name;
          if (!row.image && cgCoin.image) updateData.image = cgCoin.image;
        }

        // Secondary: DeFiLlama (when CoinGecko didn't have this ticker, OR
        // when CG was up but didn't return a price). DefiLlama's recently-
        // added price field is real — different upstream from CG so it's a
        // genuine independent signal.
        if (!updateData.price) {
          const llamaCoin =
            (row.coingeckoId ? llamaByGecko.get(row.coingeckoId) : undefined) ??
            llamaByTicker.get(row.ticker.toUpperCase());
          if (llamaCoin) {
            const llamaPrice = llamaCoin.price;
            const llamaMcap = llamaCoin.circulating?.peggedUSD;
            const wroteSomething =
              llamaPrice != null && Number.isFinite(llamaPrice) ||
              llamaMcap != null && Number.isFinite(llamaMcap);
            if (wroteSomething) {
              fromLlama++;
              priceSource = 'defillama';
              if (llamaPrice != null && Number.isFinite(llamaPrice)) {
                updateData.price = String(llamaPrice);
              }
              if (llamaMcap != null && Number.isFinite(llamaMcap)) {
                updateData.marketCap = String(llamaMcap);
              }
              if (!row.name || row.name === 'UNKNOWN') updateData.name = llamaCoin.name;
            }
          }
        }

        // Cleanup: if neither source provided a price AND the stored price is
        // the legacy "$1.00 lie" string from pre-May syncs, null it out. Real
        // CoinGecko/DeFiLlama prices stay untouched.
        const legacyOnePriceLie = row.price === '1' || row.price === '1.0' || row.price === '1.00';
        if (!updateData.price && legacyOnePriceLie && !cgCoin) {
          updateData.price = null;
        }

        if (priceSource) {
          updateData.priceSource = priceSource;
        }

        // Stamp lastVolumeAt whenever this row reports real volume, so the
        // dormancy clock (has-mcap-but-no-volume-30d) only ticks for coins
        // that have genuinely gone quiet. See shared/stablecoin-dormancy.ts.
        if (
          'volume24h' in updateData &&
          (Number(updateData.volume24h) || 0) >= DORMANCY_VOLUME_FLOOR_USD
        ) {
          updateData.lastVolumeAt = new Date();
        }

        // Only persist if we actually have something market-data-ish to write.
        const hasMarketData =
          'price' in updateData ||
          'marketCap' in updateData ||
          'volume24h' in updateData ||
          'change24h' in updateData ||
          'sparkline' in updateData;

        if (hasMarketData) {
          await db
            .update(publicStablecoins)
            .set(updateData)
            .where(eq(publicStablecoins.id, row.id));
          results.updated++;
        } else {
          noSource++;
          results.skipped++;
        }
      } catch (err) {
        console.error(`${logPrefix} Failed to update ${row.ticker}:`, err);
        results.failed++;
      }
    }

    console.log(
      `${logPrefix} Sync complete. Updated: ${results.updated}, ` +
      `Skipped: ${results.skipped}, Failed: ${results.failed}. ` +
      `Sources: CG=${fromCg}, DL=${fromLlama}, None=${noSource}.`,
    );

    _syncStatus.lastRunAt = new Date().toISOString();
    _syncStatus.coingeckoOk = cgOk;
    _syncStatus.coingeckoCount = cgData.length;
    _syncStatus.coingeckoError = cgError;
    _syncStatus.defillamaOk = llamaOk;
    _syncStatus.defillamaCount = llamaData.length;
    _syncStatus.defillamaError = llamaError;
    _syncStatus.updated = results.updated;
    _syncStatus.failed = results.failed;
    _syncStatus.skipped = results.skipped;
    _syncStatus.durationMs = Date.now() - startedAt;
    _syncStatus.coinsFromCoingecko = fromCg;
    _syncStatus.coinsFromDefillama = fromLlama;
    _syncStatus.coinsWithNoSource = noSource;
    _syncStatus.coingeckoTickerSample = cgData.slice(0, 10).map(c => (c.symbol || '').toUpperCase());
    return results;
  } catch (error) {
    console.error(`${logPrefix} Critical error:`, error);
    _syncStatus.lastRunAt = new Date().toISOString();
    _syncStatus.durationMs = Date.now() - startedAt;
    throw error;
  }
}

// ─── SLOW SYNC ────────────────────────────────────────────────────────────────
// Runs once on server startup and then every 7 days. Fills in MISSING static
// fields (image, blockchains, contractAddresses, description, website, peg/
// backing) via CoinGecko /coins/{id} (already wired in services/coingecko.ts
// as fetchCoinGeckoCoinDetail). Never overwrites existing data.

export async function syncStablecoinStaticData() {
  const logPrefix = '[StaticSync]';
  console.log(`${logPrefix} Starting slow sync (logos, chains, contracts) via CoinGecko detail...`);

  try {
    const db = getDb();
    if (!db) throw new Error('Database not available');

    // Fetch coins that are missing image OR contractAddresses OR description
    // AND have a coingeckoId (so we know where to look them up).
    const toEnrich = await db
      .select({
        id: publicStablecoins.id,
        ticker: publicStablecoins.ticker,
        coingeckoId: publicStablecoins.coingeckoId,
        image: publicStablecoins.image,
        blockchains: publicStablecoins.blockchains,
        contractAddresses: publicStablecoins.contractAddresses,
        description: publicStablecoins.description,
        website: publicStablecoins.website,
        continent: publicStablecoins.continent,
        pegCurrency: publicStablecoins.pegCurrency,
      })
      .from(publicStablecoins)
      .where(
        and(
          eq(publicStablecoins.live, 1),
          isNotNull(publicStablecoins.coingeckoId),
          or(
            isNull(publicStablecoins.image),
            isNull(publicStablecoins.contractAddresses),
            sql`${publicStablecoins.contractAddresses} = ''`,
            sql`${publicStablecoins.contractAddresses} = '[]'`,
            isNull(publicStablecoins.description),
          )
        )
      );

    if (toEnrich.length === 0) {
      console.log(`${logPrefix} All coins already enriched. Nothing to do.`);
      return;
    }

    console.log(`${logPrefix} Enriching ${toEnrich.length} coins from CoinGecko metadata...`);

    const { fetchCoinGeckoCoinDetail } = await import('./coingecko');

    let updated = 0;
    let failed = 0;

    for (const coin of toEnrich) {
      try {
        if (!coin.coingeckoId) {
          failed++;
          continue;
        }
        const detail = await fetchCoinGeckoCoinDetail(coin.coingeckoId);
        if (!detail || detail.symbol === '?' || detail.name === 'Unknown') {
          failed++;
          await sleep(500);
          continue;
        }

        const updateData: Record<string, any> = { updatedAt: new Date() };

        // Logo — only if missing.
        if (!coin.image && detail.image?.large) {
          updateData.image = detail.image.large;
        }

        // Description — only if missing.
        if (!coin.description && detail.description?.en) {
          updateData.description = detail.description.en.replace(/<[^>]*>/g, '').slice(0, 2000);
        }

        // Website — only if missing.
        if (!coin.website && detail.links?.homepage?.[0]) {
          updateData.website = detail.links.homepage[0];
        }

        // Contracts + chains — only if missing.
        if (
          (!coin.contractAddresses || coin.contractAddresses === '' || coin.contractAddresses === '[]') &&
          detail.platforms &&
          Object.keys(detail.platforms).length > 0
        ) {
          const blockchains = Object.keys(detail.platforms);
          const contractAddresses = Object.entries(detail.platforms)
            .filter(([, addr]) => addr)
            .map(([chain, address]) => ({ chain, address }));
          updateData.blockchains = JSON.stringify(blockchains);
          updateData.contractAddresses = JSON.stringify(contractAddresses);
        }

        // Continent — only if missing, derive from peg currency.
        if (!coin.continent && coin.pegCurrency) {
          const c = getContinentFromCurrency(coin.pegCurrency);
          if (c) updateData.continent = c;
        }

        if (Object.keys(updateData).length > 1) {
          await db
            .update(publicStablecoins)
            .set(updateData)
            .where(eq(publicStablecoins.id, coin.id));
          updated++;
        }
      } catch (err: any) {
        console.error(`${logPrefix} Error enriching ${coin.ticker}: ${err.message}`);
        failed++;
      }

      // Polite pacing — keyless CoinGecko enforces IP-based limits.
      await sleep(1500);
    }

    console.log(`${logPrefix} Static sync complete. Updated: ${updated}, Failed/Skipped: ${failed}`);
  } catch (error) {
    console.error(`${logPrefix} Critical error during static sync:`, error);
  }
}

// ─── ONE-OFF LEGACY DATA SCRUBBER ────────────────────────────────────────────
// Cleans up junk values written by previous (legacy) syncs that no longer
// match reality. Idempotent — running multiple times is safe.

export async function scrubLegacyStablecoinJunk() {
  const logPrefix = '[Scrub]';
  const db = getDb();
  if (!db) return;

  try {
    // Volume that's absurdly low for a top stablecoin (e.g. USDT showing
    // $99.98). Anything with mcap > $100M and volume < $10k is fake data
    // left behind by a bad sync.
    const result = await db.execute(sql`
      UPDATE "publicStablecoins"
      SET "volume24h" = NULL
      WHERE "live" = 1
        AND "marketCap" IS NOT NULL
        AND CAST("marketCap" AS NUMERIC) > 100000000
        AND "volume24h" IS NOT NULL
        AND "volume24h" != ''
        AND CAST("volume24h" AS NUMERIC) < 10000
    `);
    const rowCount = (result as any).rowCount ?? 0;
    if (rowCount > 0) {
      console.log(`${logPrefix} Scrubbed ${rowCount} obviously-fake volume24h values`);
    }

    // Empty-string change24h. These came from legacy sync writing '' on
    // missing data. Should be NULL so UI renders '—' instead of '+0.00%'.
    const result2 = await db.execute(sql`
      UPDATE "publicStablecoins"
      SET "change24h" = NULL
      WHERE "live" = 1
        AND "change24h" = ''
    `);
    const rowCount2 = (result2 as any).rowCount ?? 0;
    if (rowCount2 > 0) {
      console.log(`${logPrefix} Scrubbed ${rowCount2} empty-string change24h values`);
    }

    // Same for empty-string price.
    const result3 = await db.execute(sql`
      UPDATE "publicStablecoins"
      SET "price" = NULL
      WHERE "live" = 1
        AND "price" = ''
    `);
    const rowCount3 = (result3 as any).rowCount ?? 0;
    if (rowCount3 > 0) {
      console.log(`${logPrefix} Scrubbed ${rowCount3} empty-string price values`);
    }
  } catch (err) {
    console.warn(`${logPrefix} Legacy scrubber failed:`, (err as Error).message);
  }
}

// ─── PEG METRICS ─────────────────────────────────────────────────────────────
// Legacy placeholder kept for backwards-compat with the scheduler. The PHI
// index now does its own SQL aggregation in services/indices.ts — this
// function is mostly a no-op timestamp bumper for live USD-pegged coins.

export async function calculatePegMetrics() {
  const logPrefix = '[PegMetrics]';
  try {
    const db = getDb();
    if (!db) throw new Error('Database not available');

    const stablecoins = await db
      .select({
        id: publicStablecoins.id,
        price: publicStablecoins.price,
        pegCurrency: publicStablecoins.pegCurrency,
      })
      .from(publicStablecoins)
      .where(and(eq(publicStablecoins.live, 1), isNotNull(publicStablecoins.price)));

    let updated = 0;
    for (const coin of stablecoins) {
      if (coin.pegCurrency !== 'USD') continue;
      const price = parseFloat(coin.price || '0');
      if (price === 0) continue;
      await db
        .update(publicStablecoins)
        .set({ updatedAt: new Date() })
        .where(eq(publicStablecoins.id, coin.id));
      updated++;
    }

    console.log(`${logPrefix} Touched peg metrics for ${updated} stablecoins`);
    return { updated };
  } catch (error) {
    console.error(`${logPrefix} Error:`, error);
    throw error;
  }
}

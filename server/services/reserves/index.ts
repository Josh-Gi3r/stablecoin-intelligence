/**
 * Reserves sync orchestrator. Calls each per-issuer fetcher, writes the
 * normalised ReserveSnapshot to publicStablecoins.reserves as JSON text.
 *
 * Runs daily from the scheduler. On-chain sources (Maker, Chainlink PoR)
 * actually change daily; scraped attestation sources (Circle, Tether)
 * change monthly/quarterly but cost nothing to re-fetch.
 */

import { eq, sql } from 'drizzle-orm';
import { getDb } from '../../db';
import { publicStablecoins } from '../../../drizzle/schema';
import type { ReserveSnapshot } from '../../../shared/reserves';

import { fetchUsdsReserves } from './maker';
import { fetchTusdReserves } from './chainlink-por';
import { fetchUsdcReserves, fetchEurcReserves } from './circle';
import { fetchUsdtReserves } from './tether';
import {
  fetchFraxReserves,
  fetchLusdReserves,
  fetchGhoReserves,
  fetchCrvUsdReserves,
} from './defillama-protocol';
import { fetchPyusdReserves, fetchUsdpReserves } from './paxos';
import { fetchFdusdReserves } from './first-digital';
import { fetchUsdeReserves } from './ethena';
import { fetchUsdmReserves } from './mountain';

type FetcherEntry = {
  ticker: string;
  fetch: () => Promise<ReserveSnapshot | null>;
};

const FETCHERS: FetcherEntry[] = [
  // ── Centralised fiat-backed (CEX-grade transparency reports) ──────────
  { ticker: 'USDC',  fetch: fetchUsdcReserves },
  { ticker: 'EURC',  fetch: fetchEurcReserves },
  { ticker: 'USDT',  fetch: fetchUsdtReserves },
  { ticker: 'PYUSD', fetch: fetchPyusdReserves },
  { ticker: 'USDP',  fetch: fetchUsdpReserves },
  { ticker: 'FDUSD', fetch: fetchFdusdReserves },
  { ticker: 'TUSD',  fetch: fetchTusdReserves },
  { ticker: 'USDM',  fetch: fetchUsdmReserves },
  // ── DeFi-native, on-chain verifiable ──────────────────────────────────
  { ticker: 'USDS',   fetch: fetchUsdsReserves },
  { ticker: 'FRAX',   fetch: fetchFraxReserves },
  { ticker: 'LUSD',   fetch: fetchLusdReserves },
  { ticker: 'GHO',    fetch: fetchGhoReserves },
  { ticker: 'CRVUSD', fetch: fetchCrvUsdReserves },
  // ── Synthetic / delta-neutral ─────────────────────────────────────────
  { ticker: 'USDE',  fetch: fetchUsdeReserves },
];

// Public ticker list — used by the UI to render an honest "we currently
// track these N issuers" message in the reserves panel. Update this by
// adding to FETCHERS above; the list is derived so it can't drift.
export const RESERVE_COVERAGE_TICKERS: string[] = FETCHERS.map((f) => f.ticker);

export type ReservesSyncResult = {
  attempted: number;
  written: number;
  skipped: number;
  errors: number;
  perTicker: Record<string, 'written' | 'skipped' | 'error'>;
};

export async function syncReserves(): Promise<ReservesSyncResult> {
  const logPrefix = '[ReservesSync]';
  console.log(`${logPrefix} Starting reserves sync for ${FETCHERS.length} issuers...`);

  const db = getDb();
  if (!db) {
    console.warn(`${logPrefix} DB not available — aborting`);
    return { attempted: 0, written: 0, skipped: 0, errors: 0, perTicker: {} };
  }

  const result: ReservesSyncResult = {
    attempted: 0,
    written: 0,
    skipped: 0,
    errors: 0,
    perTicker: {},
  };

  for (const { ticker, fetch } of FETCHERS) {
    result.attempted++;
    try {
      const snap = await fetch();
      if (!snap) {
        console.warn(`${logPrefix} ${ticker}: fetcher returned null`);
        result.skipped++;
        result.perTicker[ticker] = 'skipped';
        continue;
      }

      // Write to the row matching this ticker (case-insensitive on the column).
      const updateRes = await db
        .update(publicStablecoins)
        .set({
          reserves: JSON.stringify(snap),
          reservesSyncedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(sql`upper(${publicStablecoins.ticker}) = ${ticker.toUpperCase()}`);

      const rowCount = (updateRes as any).rowCount ?? (updateRes as any).count ?? 0;
      if (rowCount === 0) {
        // No row for that ticker yet. Skip — the market-data sync will create
        // it on a future run, then we'll have a target next time.
        console.warn(`${logPrefix} ${ticker}: no matching row in publicStablecoins`);
        result.skipped++;
        result.perTicker[ticker] = 'skipped';
      } else {
        result.written++;
        result.perTicker[ticker] = 'written';
        console.log(`${logPrefix} ${ticker}: wrote snapshot (${snap.confidence}, asOf ${snap.asOf})`);
      }
    } catch (err) {
      console.error(`${logPrefix} ${ticker}: error`, (err as Error).message);
      result.errors++;
      result.perTicker[ticker] = 'error';
    }
  }

  console.log(
    `${logPrefix} Done. Attempted: ${result.attempted}, Written: ${result.written}, ` +
    `Skipped: ${result.skipped}, Errors: ${result.errors}`,
  );
  return result;
}

// Status tracker for /api/admin/sync-status. The reserves sync runs much
// less often than market-data so we keep this lightweight.
let _lastResult: ReservesSyncResult | null = null;
let _lastRunAt: string | null = null;

export function getReservesSyncStatus() {
  return { lastRunAt: _lastRunAt, result: _lastResult };
}

export async function runAndTrackReservesSync() {
  _lastRunAt = new Date().toISOString();
  _lastResult = await syncReserves();
  return _lastResult;
}

// Read the latest stored snapshot for a ticker. Used by the tRPC procedure.
export async function readReserves(ticker: string): Promise<{
  snapshot: ReserveSnapshot | null;
  reservesSyncedAt: Date | null;
}> {
  const db = getDb();
  if (!db) return { snapshot: null, reservesSyncedAt: null };
  const rows = await db
    .select({
      reserves: publicStablecoins.reserves,
      reservesSyncedAt: publicStablecoins.reservesSyncedAt,
    })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.ticker, ticker.toUpperCase()))
    .limit(1);
  const row = rows[0];
  if (!row?.reserves) return { snapshot: null, reservesSyncedAt: row?.reservesSyncedAt ?? null };
  try {
    return {
      snapshot: JSON.parse(row.reserves) as ReserveSnapshot,
      reservesSyncedAt: row.reservesSyncedAt ?? null,
    };
  } catch {
    return { snapshot: null, reservesSyncedAt: row.reservesSyncedAt ?? null };
  }
}

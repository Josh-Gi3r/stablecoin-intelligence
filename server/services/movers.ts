/**
 * Movers service — computes 7-day biggest market-cap movers across
 * publicStablecoins. Uses a lightweight history table to snapshot daily
 * market caps so we can compare today vs 7 days ago.
 *
 * The history table (`stablecoin_mcap_history`) is created on demand from
 * raw SQL so we don't need a drizzle migration roundtrip. Columns:
 *
 *   coin_id   varchar — FK to publicStablecoins.id
 *   ticker    varchar — denormalized for fast queries
 *   mcap_usd  numeric — daily snapshot
 *   day       date    — UTC day, PK with coin_id
 *
 * Cron snapshots at 00:05 UTC daily. /api/stablecoins/movers reads the
 * computed top movers from the in-memory cache (refreshed every hour).
 */

import { getDb } from "../db";
import { sql } from "drizzle-orm";
import { toIsoSafe } from "./safe-date";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export type Mover = {
  id: string;
  ticker: string;
  name: string | null;
  image: string | null;
  marketCapUsd: number;
  marketCapPrev7dUsd: number;
  changeUsd: number;
  changePct: number;
};

export type MoversReport = {
  gainers: Mover[];     // top 10 by % change (gainers only)
  losers: Mover[];      // top 10 by % change (losers, biggest negative first)
  topAbsoluteUsd: Mover[]; // top 10 by absolute USD change (gains and losses)
  newLaunches7d: { id: string; ticker: string; name: string | null; firstSeenAt: string }[];
  updatedAt: string;
  baselineDate: string | null;
};

let _cache: { data: MoversReport; fetchedAt: number } | null = null;

export async function ensureMoversSchema(): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS stablecoin_mcap_history (
      coin_id varchar(255) NOT NULL,
      ticker varchar(50) NOT NULL,
      mcap_usd numeric NOT NULL,
      day date NOT NULL,
      PRIMARY KEY (coin_id, day)
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS stablecoin_mcap_history_day_idx
      ON stablecoin_mcap_history(day)
  `);
}

/**
 * Snapshot today's market cap for every live stablecoin row. Idempotent —
 * uses ON CONFLICT so re-running on the same UTC day is safe.
 */
export async function snapshotDailyMcaps(): Promise<{ rows: number }> {
  const db = getDb();
  if (!db) return { rows: 0 };
  await ensureMoversSchema();
  const result = await db.execute<any>(sql`
    INSERT INTO stablecoin_mcap_history (coin_id, ticker, mcap_usd, day)
    SELECT
      "id",
      "ticker",
      CAST("marketCap" AS NUMERIC),
      (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
    FROM "publicStablecoins"
    WHERE "live" = 1
      AND "marketCap" IS NOT NULL
      AND "marketCap" != ''
      AND "marketCap" ~ '^[0-9]+(\\.[0-9]+)?$'
      AND CAST("marketCap" AS NUMERIC) > 0
    ON CONFLICT (coin_id, day) DO UPDATE SET
      mcap_usd = EXCLUDED.mcap_usd
  `);
  const rowCount = (result as any).rowCount ?? 0;
  console.log(`[movers] snapshot wrote ${rowCount} rows`);
  return { rows: rowCount };
}

export async function getMoversReport(): Promise<MoversReport | null> {
  const now = Date.now();
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) {
    return _cache.data;
  }

  const db = getDb();
  if (!db) return null;
  await ensureMoversSchema();

  try {
    // Top gainers + losers by % change vs 7d-ago snapshot.
    // We pick the snapshot closest to 7 days ago that we actually have.
    const result = await db.execute<any>(sql`
      WITH latest AS (
        SELECT
          ps."id",
          ps."ticker",
          ps."name",
          ps."image",
          CAST(ps."marketCap" AS NUMERIC) AS mcap_now
        FROM "publicStablecoins" ps
        WHERE ps."live" = 1
          AND ps."marketCap" IS NOT NULL
          AND ps."marketCap" != ''
          AND ps."marketCap" ~ '^[0-9]+(\\.[0-9]+)?$'
          AND CAST(ps."marketCap" AS NUMERIC) > 1000000
      ),
      prev AS (
        SELECT DISTINCT ON (h.coin_id)
          h.coin_id,
          h.mcap_usd AS mcap_prev,
          h.day AS prev_day
        FROM stablecoin_mcap_history h
        WHERE h.day <= ((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - INTERVAL '6 days')
        ORDER BY h.coin_id, h.day DESC
      )
      SELECT
        latest."id",
        latest."ticker",
        latest."name",
        latest."image",
        latest.mcap_now,
        prev.mcap_prev,
        prev.prev_day
      FROM latest
      LEFT JOIN prev ON prev.coin_id = latest."id"
      WHERE prev.mcap_prev IS NOT NULL
        AND prev.mcap_prev > 0
    `);

    const rows: any[] = (result as any).rows ?? [];
    const movers: Mover[] = rows.map((r) => {
      const mcapUsd = Number(r.mcap_now);
      const prev = Number(r.mcap_prev);
      const changeUsd = mcapUsd - prev;
      const changePct = prev > 0 ? (changeUsd / prev) * 100 : 0;
      return {
        id: String(r.id),
        ticker: String(r.ticker),
        name: r.name ? String(r.name) : null,
        image: r.image ? String(r.image) : null,
        marketCapUsd: mcapUsd,
        marketCapPrev7dUsd: prev,
        changeUsd,
        changePct,
      };
    });

    const gainers = [...movers]
      .filter((m) => m.changePct > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, 10);

    const losers = [...movers]
      .filter((m) => m.changePct < 0)
      .sort((a, b) => a.changePct - b.changePct)
      .slice(0, 10);

    const topAbsoluteUsd = [...movers]
      .sort((a, b) => Math.abs(b.changeUsd) - Math.abs(a.changeUsd))
      .slice(0, 10);

    // 7d new launches — coins that exist in publicStablecoins but have NO
    // history row from before today-7d. Caps at 25 entries to avoid
    // long-tail noise.
    const launchesResult = await db.execute<any>(sql`
      SELECT ps."id", ps."ticker", ps."name", ps."createdAt"
      FROM "publicStablecoins" ps
      LEFT JOIN (
        SELECT coin_id, MIN(day) AS first_day
        FROM stablecoin_mcap_history
        GROUP BY coin_id
      ) h ON h.coin_id = ps."id"
      WHERE ps."live" = 1
        AND ps."createdAt" >= (CURRENT_TIMESTAMP - INTERVAL '7 days')
      ORDER BY ps."createdAt" DESC
      LIMIT 25
    `);
    const launchRows: any[] = (launchesResult as any).rows ?? [];
    const newLaunches7d = launchRows.map((r) => ({
      id: String(r.id),
      ticker: String(r.ticker),
      name: r.name ? String(r.name) : null,
      firstSeenAt: toIsoSafe(r.createdAt),
    }));

    const baselineDate =
      rows.length > 0 && rows[0]?.prev_day
        ? toIsoSafe(rows[0].prev_day).slice(0, 10)
        : null;

    const data: MoversReport = {
      gainers,
      losers,
      topAbsoluteUsd,
      newLaunches7d,
      updatedAt: new Date().toISOString(),
      baselineDate,
    };
    _cache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[movers] report compute failed:", err);
    return _cache?.data ?? null;
  }
}

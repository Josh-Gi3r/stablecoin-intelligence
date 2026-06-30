/**
 * Boot-time schema healer.
 *
 * `drizzle-kit push` was supposed to apply new columns to prod but was
 * never run after the `priceSource` column was added in the audit branch,
 * and again after `reserves` / `reservesSyncedAt` were added for the
 * Reserves Live Pulse panel. The symptom is that every
 * `[MarketDataSync] Failed to update X: PostgresError: column "priceSource"
 * does not exist` log line floods the console and prices never refresh.
 *
 * This file ships an idempotent `ALTER TABLE … ADD COLUMN IF NOT EXISTS`
 * runner that fires once on boot. It only adds columns — never drops, never
 * renames, never changes types — so it's safe to run on every restart and
 * safe to keep around indefinitely. Once prod has these columns, the
 * statements become no-ops.
 *
 * Each ALTER is a separate statement so a partial failure (e.g. a permission
 * error on one column) doesn't block the rest.
 */

import { sql } from 'drizzle-orm';
import { getDb } from '../db';

// Tables created on boot. Idempotent — safe to run on every restart.
const REQUIRED_TABLES: Array<{ name: string; ddl: string }> = [
  {
    name: 'indices_state',
    ddl: `CREATE TABLE IF NOT EXISTS "indices_state" (
            "key"         varchar(64) PRIMARY KEY,
            "payload"     text NOT NULL,
            "computed_at" timestamp NOT NULL,
            "status"      varchar(16) NOT NULL,
            "updated_at"  timestamp NOT NULL DEFAULT NOW()
          )`,
  },
  {
    name: 'drama_cards',
    ddl: `CREATE TABLE IF NOT EXISTS "drama_cards" (
            "id"          serial PRIMARY KEY,
            "rank"        integer NOT NULL,
            "headline"    text NOT NULL,
            "summary"     text NOT NULL,
            "source_url"  text NOT NULL,
            "source_name" varchar(128),
            "published_at" timestamp,
            "computed_at" timestamp NOT NULL,
            "raw_score"   varchar(20)
          )`,
  },
];

// Columns that have been added to drizzle/schema.ts since the last prod
// `db:push`. Each entry runs verbatim — keep the DDL minimal and explicit.
const REQUIRED_COLUMNS: Array<{ name: string; ddl: string }> = [
  {
    name: 'priceSource',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "priceSource" varchar(32)`,
  },
  {
    name: 'reserves',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "reserves" text`,
  },
  {
    name: 'reservesSyncedAt',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "reservesSyncedAt" timestamp`,
  },
  {
    name: 'classifierResult',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "classifierResult" text`,
  },
  {
    name: 'classifierCheckedAt',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "classifierCheckedAt" timestamp`,
  },
  {
    name: 'pegDeviation30dBps',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "pegDeviation30dBps" varchar(32)`,
  },
  {
    name: 'lastVolumeAt',
    ddl: `ALTER TABLE "publicStablecoins"
            ADD COLUMN IF NOT EXISTS "lastVolumeAt" timestamp`,
  },
  // drama_cards.raw_score — added after the table was first created in prod;
  // CREATE TABLE IF NOT EXISTS is a no-op on existing tables so we need an
  // explicit ALTER to backfill the missing column.
  {
    name: 'drama_cards.raw_score',
    ddl: `ALTER TABLE "drama_cards"
            ADD COLUMN IF NOT EXISTS "raw_score" varchar(20)`,
  },
];

export async function ensureSchema(): Promise<void> {
  const db = getDb();
  if (!db) {
    console.warn('[ensureSchema] DB not available — skipping');
    return;
  }
  for (const tbl of REQUIRED_TABLES) {
    try {
      await db.execute(sql.raw(tbl.ddl));
      console.log(`[ensureSchema] Verified table ${tbl.name}`);
    } catch (err) {
      console.error(
        `[ensureSchema] Failed to ensure table ${tbl.name}:`,
        (err as Error).message,
      );
    }
  }
  for (const col of REQUIRED_COLUMNS) {
    try {
      await db.execute(sql.raw(col.ddl));
      console.log(`[ensureSchema] Verified column ${col.name}`);
    } catch (err) {
      console.error(
        `[ensureSchema] Failed to ensure column ${col.name}:`,
        (err as Error).message,
      );
    }
  }

  // (Phase 6 boot-time un-retire removed — was meant to be a one-shot fix
  // for the catalogue-sync-killed rows incident. Kept here as a comment so
  // future readers know what used to be here and why it's gone:
  //   - It un-retired every classifier-rejected row on every boot.
  //   - cleanup-excluded then re-retired the ones still in the reject list
  //     20s later, producing pointless flip-flop UPDATEs.
  //   - Once catalogue-sync is re-enabled with corrected rules it owns
  //     the live/retired decision; un-retiring everything would actively
  //     fight it.
  // If you need to bring something back, use `reactivateStablecoins` —
  // it re-checks the current exclusion gates and only restores rows that
  // pass policy today.)
}

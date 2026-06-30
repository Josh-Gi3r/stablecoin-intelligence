/**
 * Bloomberg-tier feature tables — auto-created on first boot.
 * Idempotent (CREATE TABLE IF NOT EXISTS). Called from the scheduler startup.
 */
import { sql, eq, desc, and } from 'drizzle-orm';
import { getDb } from '../db';
import * as schema from '../../drizzle/schema';

export async function ensureBloombergSchema(): Promise<void> {
  const db = getDb();
  if (!db) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "coinEvents" (
      id          SERIAL PRIMARY KEY,
      ticker      VARCHAR(50) NOT NULL,
      "eventDate" VARCHAR(20) NOT NULL,
      "eventType" VARCHAR(40) NOT NULL,
      severity    VARCHAR(20) DEFAULT 'normal',
      title       TEXT NOT NULL,
      description TEXT,
      "sourceUrl" TEXT,
      "createdAt" TIMESTAMP DEFAULT NOW() NOT NULL
    )
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "coinEvents_ticker_idx"
      ON "coinEvents"(ticker)
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "userAlerts" (
      id             SERIAL PRIMARY KEY,
      email          TEXT NOT NULL,
      ticker         VARCHAR(50) NOT NULL,
      "thresholdBps" INTEGER NOT NULL,
      "isActive"     BOOLEAN DEFAULT TRUE,
      "lastFiredAt"  TIMESTAMP,
      "createdAt"    TIMESTAMP DEFAULT NOW() NOT NULL
    )
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "userAlerts_ticker_idx"
      ON "userAlerts"(ticker) WHERE "isActive" = TRUE
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "stablecoinPriceHistory" (
      id             SERIAL PRIMARY KEY,
      ticker         VARCHAR(50) NOT NULL,
      date           VARCHAR(12) NOT NULL,
      "priceUsd"     VARCHAR(30),
      "marketCapUsd" VARCHAR(30),
      "volume24hUsd" VARCHAR(30),
      "createdAt"    TIMESTAMP DEFAULT NOW() NOT NULL,
      UNIQUE(ticker, date)
    )
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "stablecoinPriceHistory_ticker_idx"
      ON "stablecoinPriceHistory"(ticker)
  `);
}

// ── Coin Events ───────────────────────────────────────────────────────────────

export async function getCoinEvents(ticker: string) {
  const db = getDb();
  if (!db) return [];
  return db
    .select()
    .from(schema.coinEvents)
    .where(eq(schema.coinEvents.ticker, ticker.toUpperCase()))
    .orderBy(desc(schema.coinEvents.eventDate));
}

export async function addCoinEvent(event: typeof schema.coinEvents.$inferInsert) {
  const db = getDb();
  if (!db) throw new Error('Database not available');
  const [row] = await db.insert(schema.coinEvents).values(event).returning();
  return row;
}

// ── User Alerts ───────────────────────────────────────────────────────────────

export async function getActiveAlerts() {
  const db = getDb();
  if (!db) return [];
  return db
    .select()
    .from(schema.userAlerts)
    .where(eq(schema.userAlerts.isActive, true));
}

export async function upsertAlert(email: string, ticker: string, thresholdBps: number) {
  const db = getDb();
  if (!db) throw new Error('Database not available');
  await db
    .insert(schema.userAlerts)
    .values({ email, ticker: ticker.toUpperCase(), thresholdBps, isActive: true })
    .onConflictDoNothing(); // multiple alerts per email+ticker allowed; simplest
  const rows = await db
    .select()
    .from(schema.userAlerts)
    .where(
      and(
        eq(schema.userAlerts.email, email),
        eq(schema.userAlerts.ticker, ticker.toUpperCase()),
        eq(schema.userAlerts.isActive, true),
      )
    )
    .orderBy(desc(schema.userAlerts.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function deleteAlertByEmail(email: string, ticker: string) {
  const db = getDb();
  if (!db) return;
  await db
    .update(schema.userAlerts)
    .set({ isActive: false })
    .where(
      and(
        eq(schema.userAlerts.email, email),
        eq(schema.userAlerts.ticker, ticker.toUpperCase()),
      )
    );
}

export async function markAlertFired(id: number) {
  const db = getDb();
  if (!db) return;
  await db
    .update(schema.userAlerts)
    .set({ lastFiredAt: new Date() })
    .where(eq(schema.userAlerts.id, id));
}

// ── Price History ─────────────────────────────────────────────────────────────

export async function getPriceHistoryFromDb(ticker: string, days: number) {
  const db = getDb();
  if (!db) return [];
  // Compute the cutoff date in UTC to avoid off-by-one across timezones
  const cutoff = new Date(Date.now());
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  const cutoffStr = cutoff.toISOString().slice(0, 10); // "YYYY-MM-DD"

  const rows = await db
    .select()
    .from(schema.stablecoinPriceHistory)
    .where(
      and(
        eq(schema.stablecoinPriceHistory.ticker, ticker.toUpperCase()),
        sql`date >= ${cutoffStr}`,
      )
    )
    .orderBy(schema.stablecoinPriceHistory.date);

  return rows;
}

export async function upsertDailyPrice(
  ticker: string,
  date: string,
  priceUsd: string | null,
  marketCapUsd: string | null,
  volume24hUsd: string | null,
) {
  const db = getDb();
  if (!db) return;
  await db
    .insert(schema.stablecoinPriceHistory)
    .values({
      ticker: ticker.toUpperCase(),
      date,
      priceUsd,
      marketCapUsd,
      volume24hUsd,
    })
    .onConflictDoNothing();
}

/**
 * Waitlist Registration Tests
 *
 * Uses an isolated postgres connection (not the db.ts singleton) to avoid
 * interference from the running dev server's connection pool.
 */
import { describe, it, expect, afterAll, beforeAll } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { waitlist } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import * as schema from "../drizzle/schema";

const POSTGRES_URL = process.env.POSTGRES_URL;

let sql: ReturnType<typeof postgres>;
let db: ReturnType<typeof drizzle<typeof schema>>;

const TEST_EMAILS = [
  "test@example.com",
  "minimal@example.com",
  "valid@example.com",
  "home@example.com",
  "news@example.com",
  "swap@example.com",
  "stablecoins@example.com",
  "knowledge@example.com",
  "other@example.com",
];

beforeAll(() => {
  if (!POSTGRES_URL) return; // suite is skipped via describe.skipIf above
  // Use isolated connection - no ssl: 'require' which causes CONNECT_TIMEOUT
  sql = postgres(POSTGRES_URL, { max: 2, connect_timeout: 15 });
  db = drizzle(sql, { schema });
});

afterAll(async () => {
  if (db) {
    for (const email of TEST_EMAILS) {
      await db.delete(waitlist).where(eq(waitlist.email, email));
    }
  }
  if (sql) await sql.end();
});

describe.skipIf(!POSTGRES_URL)("Waitlist Registration", () => {
  it("should insert a waitlist entry with all fields", async () => {
    // Clean up first
    await db.delete(waitlist).where(eq(waitlist.email, "test@example.com"));

    await db.insert(waitlist).values({
      email: "test@example.com",
      name: "Test User",
      stablecoinChoice: "USDC",
      telegram: "@testuser",
      pageSource: "home",
    });

    const entries = await db
      .select()
      .from(waitlist)
      .where(eq(waitlist.email, "test@example.com"));

    expect(entries.length).toBe(1);
    expect(entries[0]?.name).toBe("Test User");
    expect(entries[0]?.stablecoinChoice).toBe("USDC");
    expect(entries[0]?.telegram).toBe("@testuser");
    expect(entries[0]?.pageSource).toBe("home");
  }, 15000);

  it("should insert a waitlist entry with only required fields", async () => {
    await db.delete(waitlist).where(eq(waitlist.email, "minimal@example.com"));

    await db.insert(waitlist).values({
      email: "minimal@example.com",
      name: "Minimal User",
      pageSource: "stablecoins",
    });

    const entries = await db
      .select()
      .from(waitlist)
      .where(eq(waitlist.email, "minimal@example.com"));

    expect(entries.length).toBe(1);
    expect(entries[0]?.name).toBe("Minimal User");
    expect(entries[0]?.pageSource).toBe("stablecoins");
    expect(entries[0]?.stablecoinChoice).toBeNull();
    expect(entries[0]?.telegram).toBeNull();
  }, 15000);

  it("should insert with valid email format", async () => {
    await db.delete(waitlist).where(eq(waitlist.email, "valid@example.com"));

    await db.insert(waitlist).values({
      email: "valid@example.com",
      name: "Valid User",
      pageSource: "news",
    });

    const entries = await db
      .select()
      .from(waitlist)
      .where(eq(waitlist.email, "valid@example.com"));

    expect(entries.length).toBe(1);
    expect(entries[0]?.email).toBe("valid@example.com");
  }, 15000);

  it("should accept all valid pageSource values", async () => {
    const pageSources = ["home", "news", "swap", "stablecoins", "knowledge", "other"] as const;

    for (const pageSource of pageSources) {
      const email = `${pageSource}@example.com`;
      await db.delete(waitlist).where(eq(waitlist.email, email));

      await db.insert(waitlist).values({
        email,
        name: `${pageSource} User`,
        pageSource,
      });

      const entries = await db
        .select()
        .from(waitlist)
        .where(eq(waitlist.email, email));

      expect(entries.length).toBe(1);
      expect(entries[0]?.pageSource).toBe(pageSource);
    }
  }, 30000);
});

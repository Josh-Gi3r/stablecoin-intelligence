import { describe, it, expect } from 'vitest';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { articles } from '../drizzle/schema';
import { count } from 'drizzle-orm';

const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;

describe.skipIf(!connectionString)('PostgreSQL Connection', () => {
  it('should connect to Railway PostgreSQL database using POSTGRES_URL', async () => {

    const sql = postgres(connectionString!, { max: 1 });
    const db = drizzle(sql);

    try {
      // Test connection by counting articles (pure JS, no native binary)
      const result = await db.select({ count: count() }).from(articles);
      const articleCount = Number(result[0]?.count ?? 0);

      expect(articleCount).toBeGreaterThanOrEqual(0);

      console.log(`✅ Successfully connected to PostgreSQL via Drizzle (pure JS). Found ${articleCount} articles.`);
    } catch (error) {
      console.error('❌ Failed to connect to PostgreSQL:', error);
      throw error;
    } finally {
      await sql.end();
    }
  }, 30000); // 30 second timeout for database connection
});;

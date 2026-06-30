/**
 * debug_featured.mjs — Run the exact query used by getFeaturedArticle in db.ts
 * to see what the server would return.
 */
import mysql from 'mysql2/promise';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) { console.error('DATABASE_URL not set'); process.exit(1); }

async function main() {
  const conn = await mysql.createConnection(DATABASE_URL);

  // Exact query from db.ts getFeaturedArticle:
  // .where(and(eq(articles.status, 'published'), gte(articles.featured, 1)))
  // .orderBy(desc(articles.featured), desc(articles.publishedAt))
  // .limit(1)
  const [rows] = await conn.execute(
    `SELECT id, featured, status, LEFT(title,80) as title, publishedAt
     FROM articles
     WHERE status = 'published' AND featured >= 1
     ORDER BY featured DESC, publishedAt DESC
     LIMIT 5`
  );
  console.log('=== TOP 5 by (featured DESC, publishedAt DESC) ===');
  for (const r of rows) {
    console.log(`  [${r.featured}] id=${r.id} status=${r.status} pub=${r.publishedAt?.toISOString?.()?.substring(0,10)} ${r.title}`);
  }

  // Also check Coinbase article specifically
  const [coinbase] = await conn.execute(
    "SELECT id, featured, status, LEFT(title,80) as title FROM articles WHERE title LIKE '%Coinbase%Brutal%' LIMIT 3"
  );
  console.log('\n=== Coinbase Brutal Week article ===');
  for (const r of coinbase) {
    console.log(`  [${r.featured}] id=${r.id} status=${r.status} ${r.title}`);
  }

  await conn.end();
}

main().catch(e => { console.error(e.message); process.exit(1); });

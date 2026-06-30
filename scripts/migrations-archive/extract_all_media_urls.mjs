/**
 * Extract all files.manuscdn.com URLs from the PostgreSQL database.
 * Covers: articles.image, clips (from clips.ts), and any other media fields.
 */
import { readFileSync } from 'fs';
import pg from 'pg';
const { Client } = pg;

const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

// 1. Article images
const articles = await client.query(`
  SELECT id, slug, image 
  FROM articles 
  WHERE image IS NOT NULL AND image != ''
  ORDER BY id
`);

console.log(`\n=== ARTICLE IMAGES (${articles.rows.length}) ===`);
const articleUrls = [];
for (const row of articles.rows) {
  console.log(`[${row.id}] ${row.slug}: ${row.image}`);
  articleUrls.push({ id: row.id, slug: row.slug, url: row.image, type: 'article-image' });
}

// 2. Knowledge articles (learning guides)
const knowledge = await client.query(`
  SELECT id, slug, image 
  FROM "knowledgeArticles" 
  WHERE image IS NOT NULL AND image != ''
  ORDER BY id
`);
console.log(`\n=== KNOWLEDGE ARTICLE IMAGES (${knowledge.rows.length}) ===`);
for (const row of knowledge.rows) {
  console.log(`[${row.id}] ${row.slug}: ${row.image}`);
  articleUrls.push({ id: row.id, slug: row.slug, url: row.image, type: 'knowledge-image' });
}

// 3. Stablecoin logos
const stablecoins = await client.query(`
  SELECT id, symbol, "logoUrl" 
  FROM "publicStablecoins" 
  WHERE "logoUrl" IS NOT NULL AND "logoUrl" LIKE '%manuscdn%'
  ORDER BY id
  LIMIT 20
`);
console.log(`\n=== STABLECOIN LOGOS ON MANUSCDN (sample, ${stablecoins.rows.length}) ===`);
for (const row of stablecoins.rows) {
  console.log(`[${row.id}] ${row.symbol}: ${row.logoUrl}`);
}

// Count total stablecoin logos on manuscdn
const scCount = await client.query(`
  SELECT COUNT(*) FROM "publicStablecoins" 
  WHERE "logoUrl" IS NOT NULL AND "logoUrl" LIKE '%manuscdn%'
`);
console.log(`\nTotal stablecoin logos on manuscdn.com: ${scCount.rows[0].count}`);

await client.end();

// Write all article/knowledge URLs to a JSON file for the download script
import { writeFileSync } from 'fs';
writeFileSync('/home/ubuntu/stablecoinintel_media_urls.json', JSON.stringify(articleUrls, null, 2));
console.log(`\nWrote ${articleUrls.length} URLs to /home/ubuntu/stablecoinintel_media_urls.json`);

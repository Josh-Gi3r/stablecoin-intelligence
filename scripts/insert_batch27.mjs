/**
 * insert_batch27.mjs — Insert 11 batch-27 news articles into the production
 * `articles` table.
 *
 * Idempotent: skips any slug that already exists. Featured tier is read from
 * each article's JSON (pre-encoded as 0/1/2/3). Demotes previously-featured
 * rows that aren't in this batch so only batch27's three featured articles
 * occupy the featured slots after this run.
 *
 * Usage:
 *   POSTGRES_URL=postgres://... node scripts/insert_batch27.mjs
 *   POSTGRES_URL=postgres://... node scripts/insert_batch27.mjs --dry-run
 */

import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import postgres from 'postgres';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ARTICLES_DIR = join(__dirname, 'articles-batch27');
const DRY_RUN = process.argv.includes('--dry-run');

const POSTGRES_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!POSTGRES_URL) {
  console.error('POSTGRES_URL (or DATABASE_URL) not set');
  process.exit(1);
}

const sql = postgres(POSTGRES_URL, { ssl: 'require' });

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 80);
}

async function main() {
  console.log(`=== insert_batch27.mjs ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  // ── Load all 11 JSONs ────────────────────────────────────────────────────
  const files = readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  if (files.length !== 11) {
    console.warn(`Expected 11 article JSONs, found ${files.length}. Continuing.`);
  }

  const articles = files.map((file) => {
    const raw = JSON.parse(readFileSync(join(ARTICLES_DIR, file), 'utf8'));
    const slug = slugify(raw.title);
    return { file, slug, raw };
  });

  // ── Sanity check: required fields present ────────────────────────────────
  const required = ['title', 'content', 'excerpt', 'category', 'author', 'image'];
  let missingFieldErrors = 0;
  for (const a of articles) {
    for (const field of required) {
      if (!a.raw[field]) {
        console.error(`✗ ${a.file}: missing required field "${field}"`);
        missingFieldErrors++;
      }
    }
  }
  if (missingFieldErrors > 0) {
    console.error(`\nAborting — ${missingFieldErrors} required-field error(s).`);
    await sql.end();
    process.exit(1);
  }

  // ── Step 1: Demote existing featured rows that aren't in this batch ──────
  const newSlugs = articles.map((a) => a.slug);
  const existingFeatured = await sql`
    SELECT id, slug, title, featured
    FROM articles
    WHERE featured > 0
    ORDER BY featured DESC
  `;
  const toDemote = existingFeatured.filter((r) => !newSlugs.includes(r.slug));
  console.log(`Currently-featured rows in DB: ${existingFeatured.length}`);
  console.log(`Will demote (not in new batch): ${toDemote.length}`);
  for (const row of toDemote) {
    console.log(`  ↓ demote: featured=${row.featured} → 0  | ${row.slug}`);
    if (!DRY_RUN) {
      await sql`UPDATE articles SET featured = 0 WHERE id = ${row.id}`;
    }
  }

  // ── Step 2: Insert each new article (skip if slug exists) ────────────────
  let inserted = 0;
  let skipped = 0;
  let updatedFeatured = 0;

  for (const { file, slug, raw } of articles) {
    const featured = Number(raw.featured ?? 0);
    const existing = await sql`SELECT id, featured FROM articles WHERE slug = ${slug} LIMIT 1`;
    if (existing.length > 0) {
      // Already exists — only bump featured tier if the JSON says higher.
      if (existing[0].featured !== featured) {
        console.log(`  ⟳ update featured: ${slug}  (${existing[0].featured} → ${featured})`);
        if (!DRY_RUN) {
          await sql`UPDATE articles SET featured = ${featured} WHERE id = ${existing[0].id}`;
        }
        updatedFeatured++;
      } else {
        console.log(`  - skip (exists): ${slug}`);
      }
      skipped++;
      continue;
    }

    const publishedAt = raw.publishedAt ? new Date(raw.publishedAt) : new Date();
    const status = raw.status || 'published';
    const source = raw.source || 'Stablecoin Intelligence Editorial';
    const readTime = raw.readTime || '5 min read';
    const image = raw.image || null;
    const faqData = raw.faqData ? JSON.stringify(raw.faqData) : null;

    console.log(`  + insert: featured=${featured}  ${slug}`);
    if (!DRY_RUN) {
      await sql`
        INSERT INTO articles (
          title, slug, content, excerpt, category, author,
          "publishedAt", featured, status, image, source, "readTime",
          "viewCount", "likeCount",
          "faqData"
        ) VALUES (
          ${raw.title}, ${slug}, ${raw.content}, ${raw.excerpt},
          ${raw.category}, ${raw.author},
          ${publishedAt}, ${featured}, ${status}, ${image}, ${source}, ${readTime},
          0, 0,
          ${faqData}::jsonb
        )
      `;
    }
    inserted++;
  }

  console.log(
    `\nDone. ${DRY_RUN ? 'Would have' : ''} inserted ${inserted}, skipped ${skipped}, refreshed featured on ${updatedFeatured}, demoted ${toDemote.length} old featured rows.`,
  );
  await sql.end();
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});

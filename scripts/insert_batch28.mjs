/**
 * insert_batch28.mjs — Insert 13 articles from batch 28 into the articles table.
 * Usage: POSTGRES_URL=... node scripts/insert_batch28.mjs [--dry-run]
 */
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import postgres from 'postgres';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ARTICLES_DIR = join(__dirname, 'articles-batch28');
const DRY_RUN = process.argv.includes('--dry-run');

const POSTGRES_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!POSTGRES_URL) {
  console.error('POSTGRES_URL (or DATABASE_URL) not set');
  process.exit(1);
}

const sql = postgres(POSTGRES_URL, { ssl: 'require' });

// S3 image URLs for batch 28
const IMAGE_URLS = {
  'batch28_01': 'https://static.manus.space/manus-storage/batch28_01_agentic_finance_d6437842.png',
  'batch28_02': 'https://static.manus.space/manus-storage/batch28_02_stablecoin_322b_860457de.png',
  'batch28_03': 'https://static.manus.space/manus-storage/batch28_03_tether_georgia_af58f965.png',
  'batch28_04': 'https://static.manus.space/manus-storage/batch28_04_stablr_hack_5aef0f45.png',
  'batch28_05': 'https://static.manus.space/manus-storage/batch28_05_solana_sdp_f49a1931.png',
  'batch28_06': 'https://static.manus.space/manus-storage/batch28_06_jupiter_noah_4e567962.png',
  'batch28_07': 'https://static.manus.space/manus-storage/batch28_07_tether_lemfi_6d7b49c4.png',
  'batch28_08': 'https://static.manus.space/manus-storage/batch28_08_tempo_morpho_9f3eabbb.png',
  'batch28_09': 'https://static.manus.space/manus-storage/batch28_09_ecb_rejects_09aad62a.png',
  'batch28_10': 'https://static.manus.space/manus-storage/batch28_10_coinbase_sgd_d863b05a.png',
  'batch28_11': 'https://static.manus.space/manus-storage/batch28_11_revolut_led_card_eaba638a.png',
  'batch28_12': 'https://static.manus.space/manus-storage/batch28_12_nubank_velez_470dd8a2.png',
  'batch28_13': 'https://static.manus.space/manus-storage/batch28_13_moonpay_week_6a545e23.png',
};

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 80);
}

function getImageUrl(filename) {
  const key = filename.match(/^(batch28_\d+)/)?.[1];
  return key ? IMAGE_URLS[key] : null;
}

async function main() {
  console.log(`=== insert_batch28.mjs ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  const files = readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  if (files.length !== 13) {
    console.warn(`Expected 13 article JSONs, found ${files.length}. Continuing.`);
  }

  const articles = files.map((file) => {
    const raw = JSON.parse(readFileSync(join(ARTICLES_DIR, file), 'utf8'));
    const slug = slugify(raw.title);
    const imageUrl = getImageUrl(file) || raw.image || null;
    return { file, slug, raw: { ...raw, image: imageUrl } };
  });

  // Sanity check
  const required = ['title', 'content', 'excerpt', 'category', 'author'];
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

  // Demote existing featured rows not in this batch
  const newSlugs = articles.map((a) => a.slug);
  const existingFeatured = await sql`
    SELECT id, slug, title, featured FROM articles WHERE featured > 0 ORDER BY featured DESC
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

  // Insert each article
  let inserted = 0;
  let skipped = 0;
  let updatedFeatured = 0;

  for (const { file, slug, raw } of articles) {
    const featured = Number(raw.featured ?? 0);
    const existing = await sql`SELECT id, featured FROM articles WHERE slug = ${slug} LIMIT 1`;

    if (existing.length > 0) {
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
    const faqData = raw.faqData ? JSON.stringify(raw.faqData) : null;

    console.log(`  + insert: featured=${featured}  image=${raw.image ? '✓' : '✗'}  ${slug}`);
    if (!DRY_RUN) {
      await sql`
        INSERT INTO articles (
          title, slug, content, excerpt, category, author,
          "publishedAt", featured, status, image, source, "readTime",
          "viewCount", "likeCount", "faqData"
        ) VALUES (
          ${raw.title}, ${slug}, ${raw.content}, ${raw.excerpt},
          ${raw.category}, ${raw.author},
          ${publishedAt}, ${featured}, ${status}, ${raw.image}, ${source}, ${readTime},
          0, 0, ${faqData}::jsonb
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
  await sql.end();
  process.exit(1);
});

/**
 * insert_batch27_pg.mjs — Insert batch-27 articles into PostgreSQL (the actual DB)
 * Uses POSTGRES_URL from the server environment.
 */
import pg from 'pg';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Client } = pg;
const __dirname = dirname(fileURLToPath(import.meta.url));
const ARTICLES_DIR = join(__dirname, 'scripts/articles-batch27');

const POSTGRES_URL = process.env.POSTGRES_URL;
if (!POSTGRES_URL) { console.error('POSTGRES_URL not set'); process.exit(1); }

// S3 image URLs uploaded in this session
const IMAGE_MAP = {
  'batch27_01_clarity_act_markup.png':  '/manus-storage/batch27_01_clarity_act_markup_41d98e23.png',
  'batch27_02_xi_trump_summit.png':     '/manus-storage/batch27_02_xi_trump_summit_b417dc99.png',
  'batch27_03_circle_agent_stack.png':  '/manus-storage/batch27_03_circle_agent_stack_909bae7b.png',
  'batch27_04_circle_q1_earnings.png':  '/manus-storage/batch27_04_circle_q1_earnings_c7cccdd2.png',
  'batch27_05_dtcc_tokenization.png':   '/manus-storage/batch27_05_dtcc_tokenization_e79bc9ab.png',
  'batch27_06_blackrock_tokenized.png': '/manus-storage/batch27_06_blackrock_tokenized_83b4b8f8.png',
  'batch27_07_x402_batched.png':        '/manus-storage/batch27_07_x402_batched_c8022e0b.png',
  'batch27_08_reserve_cap_fight.png':   '/manus-storage/batch27_08_reserve_cap_fight_af0ee919.png',
  'batch27_09_tokenized_gold.png':      '/manus-storage/batch27_09_tokenized_gold_bf220fe2.png',
  'batch27_10_korea_kgold.png':         '/manus-storage/batch27_10_korea_kgold_ffcabdcf.png',
  'batch27_11_redotpay_tempo.png':      '/manus-storage/batch27_11_redotpay_tempo_98864858.png',
};

function slugify(title) {
  return title.toLowerCase().replace(/[^a-z0-9\s-]/g,'').trim().replace(/\s+/g,'-').replace(/-+/g,'-').substring(0,80);
}

async function main() {
  const client = new Client({ connectionString: POSTGRES_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();

  // Step 1: Demote all currently-featured articles to 0
  const { rows: existing } = await client.query(
    'SELECT id, title, featured FROM articles WHERE featured > 0 ORDER BY featured DESC'
  );
  console.log(`Demoting ${existing.length} currently-featured articles to 0...`);
  for (const r of existing) console.log(`  ↓ [${r.featured}] ${r.title.substring(0,60)}`);
  if (existing.length > 0) {
    await client.query('UPDATE articles SET featured = 0 WHERE featured > 0');
  }

  // Step 2: Insert/update batch27 articles
  const files = readdirSync(ARTICLES_DIR).filter(f => f.endsWith('.json')).sort();
  let inserted = 0, updated = 0;

  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(ARTICLES_DIR, file), 'utf8'));
    const slug = slugify(raw.title);
    const featured = Number(raw.featured ?? 0);

    // Resolve image to S3 URL
    let image = raw.image || null;
    if (image) {
      const filename = image.split('/').pop();
      if (IMAGE_MAP[filename]) image = IMAGE_MAP[filename];
    }

    const { rows: existing } = await client.query(
      'SELECT id FROM articles WHERE slug = $1 LIMIT 1', [slug]
    );

    if (existing.length > 0) {
      await client.query(
        'UPDATE articles SET featured = $1, image = $2, "updatedAt" = NOW() WHERE id = $3',
        [featured, image, existing[0].id]
      );
      console.log(`  ⟳ updated: [${featured}] ${slug}`);
      updated++;
    } else {
      const publishedAt = raw.publishedAt ? new Date(raw.publishedAt) : new Date();
      const faqData = raw.faqData ? JSON.stringify(raw.faqData) : null;
      await client.query(
        `INSERT INTO articles (title, slug, content, excerpt, category, author, "publishedAt", featured, status, image, source, "readTime", "viewCount", "likeCount", "faqData", "createdAt", "updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,0,0,$13,NOW(),NOW())`,
        [raw.title, slug, raw.content, raw.excerpt||'', raw.category, raw.author,
         publishedAt, featured, raw.status||'published', image,
         raw.source||'Stablecoin Intelligence Editorial', raw.readTime||'5 min read', faqData]
      );
      console.log(`  + inserted: [${featured}] ${slug}`);
      inserted++;
    }
  }

  // Step 3: Verify final state
  const { rows: featuredNow } = await client.query(
    'SELECT id, title, featured, image FROM articles WHERE featured > 0 ORDER BY featured DESC'
  );
  console.log(`\n=== FEATURED NOW (${featuredNow.length}) ===`);
  for (const r of featuredNow) {
    console.log(`  [${r.featured}] id=${r.id} ${r.title.substring(0,70)}`);
    console.log(`         image: ${(r.image||'').substring(0,60)}`);
  }

  console.log(`\nDone. Inserted: ${inserted}, Updated: ${updated}`);
  await client.end();
}

main().catch(e => { console.error(e.message); process.exit(1); });

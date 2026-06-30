import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
dotenv.config({ path: '/home/ubuntu/stablecoinintel/.env' });
import { readFileSync } from 'fs';

const { default: postgres } = await import('/home/ubuntu/stablecoinintel/node_modules/postgres/src/index.js');
const sql = postgres(process.env.POSTGRES_URL, { ssl: 'require' });

// CDN URL map: filename prefix -> CDN URL
const CDN = {
  '01': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/01_clarity_act_yield_agreement_a3650a18.png',
  '02': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/02_stripe_tempo_mpp_launch_4b36bff1.png',
  '03': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/03_fomc_march_hawkish_hold_a1e6a3f6.png',
  '04': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/04_gold_crash_march_82beee1e.png',
  '05': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/05_thunes_swift_stablecoin_ba2b338e.png',
  '06': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/06_fx_usd_geopolitics_e4561abf.png',
  '07': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/07_walletconnect_stablecoin_volume_cc862f13.png',
};

// Article data
const articles = [
  {
    file: 'batch18_01_clarity_act_yield_agreement.json',
    cdnKey: '01',
    // publishedAt from JSON: 2026-03-19T10:00:00.000Z — keep as-is (non-featured)
  },
  {
    file: 'batch18_02_stripe_tempo_mpp_launch.json',
    cdnKey: '02',
    // NEW MAIN FEATURED — needs highest publishedAt to rank 1st
    // Current main (BVNK) is 2026-03-18, so give Stripe 2026-03-22
    overridePublishedAt: '2026-03-22T10:00:00.000Z',
    overrideFeatured: 1,
  },
  {
    file: 'batch18_03_fomc_march_hawkish_hold.json',
    cdnKey: '03',
  },
  {
    file: 'batch18_04_gold_crash_march.json',
    cdnKey: '04',
  },
  {
    file: 'batch18_05_thunes_swift_stablecoin.json',
    cdnKey: '05',
  },
  {
    file: 'batch18_06_fx_usd_geopolitics.json',
    cdnKey: '06',
  },
  {
    file: 'batch18_07_walletconnect_stablecoin_volume.json',
    cdnKey: '07',
  },
];

// Helper: generate slug from title
function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 80);
}

// ---- STEP 1: Rotate featured slots ----
// New rotation:
//   Stripe/Tempo = 1st (2026-03-22)
//   BVNK = 2nd (stays at 2026-03-18, already featured)
//   HSBC/StanChart = 3rd (stays at 2026-03-17, already featured)
//   Mastercard Crypto Partner drops out (was 3rd at 2026-03-16)

// Demote Mastercard Crypto Partner (was 3rd)
await sql`UPDATE articles SET featured = 0 WHERE slug = 'mastercard-launches-global-crypto-partner-program-enlisting-85-firms-from-binanc'`;
console.log('Demoted: Mastercard Crypto Partner Program (was 3rd)');

// BVNK stays featured at 2026-03-18 (now 2nd) — no change needed
// HSBC stays featured at 2026-03-17 (now 3rd) — no change needed
console.log('BVNK stays as 2nd featured (2026-03-18)');
console.log('HSBC/StanChart stays as 3rd featured (2026-03-17)');

// ---- STEP 2: Insert all 7 articles ----
let inserted = 0;
let skipped = 0;

for (const a of articles) {
  const raw = JSON.parse(readFileSync(`/home/ubuntu/batch18/articles/${a.file}`, 'utf8'));

  const title = raw.title;
  const slug = slugify(title);
  const content = raw.content || '';
  const excerpt = raw.excerpt || '';
  const category = raw.category || 'MARKET NEWS';
  const author = raw.author || 'Stablecoin Intelligence Editorial Team';
  const publishedAt = a.overridePublishedAt || raw.publishedAt || new Date().toISOString();
  const featured = a.overrideFeatured !== undefined ? a.overrideFeatured : (raw.featured || 0);
  const status = raw.status || 'published';
  const source = raw.source || '';
  const readTime = raw.readTime || '4 min read';
  const imageUrl = CDN[a.cdnKey];

  // Check for duplicate
  const existing = await sql`SELECT id FROM articles WHERE slug = ${slug}`;
  if (existing.length > 0) {
    console.log(`SKIP (exists): ${title}`);
    skipped++;
    continue;
  }

  await sql`
    INSERT INTO articles (
      title, slug, content, excerpt, category, author,
      "publishedAt", featured, status, image, source,
      "readTime", layout, "viewCount", "likeCount", "commentCount",
      "createdAt", "updatedAt"
    ) VALUES (
      ${title}, ${slug}, ${content}, ${excerpt}, ${category}, ${author},
      ${publishedAt}, ${featured}, ${status}, ${imageUrl}, ${source},
      ${readTime}, ${'standard'}, ${0}, ${0}, ${0},
      ${new Date()}, ${new Date()}
    )
  `;
  console.log(`INSERTED [featured=${featured}]: ${title}`);
  inserted++;
}

console.log(`\nDone. Inserted: ${inserted}, Skipped: ${skipped}`);

// ---- STEP 3: Verify final featured order ----
const rows = await sql`SELECT title, "publishedAt", featured FROM articles WHERE featured = 1 ORDER BY "publishedAt" DESC`;
console.log('\n=== FINAL FEATURED ARTICLES ===');
rows.forEach((r, i) => {
  console.log(`${i+1}. [${new Date(r.publishedAt).toISOString().slice(0,10)}] ${r.title}`);
});

await sql.end();

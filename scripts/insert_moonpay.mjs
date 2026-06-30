import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
dotenv.config({ path: '/home/ubuntu/stablecoinintel/.env' });
import { readFileSync } from 'fs';

const { default: postgres } = await import('/home/ubuntu/stablecoinintel/node_modules/postgres/src/index.js');
const sql = postgres(process.env.POSTGRES_URL, { ssl: 'require' });

const CDN_URL = 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/moonpay_open_source_wallet_8d11240e.webp';

const raw = JSON.parse(readFileSync('/home/ubuntu/upload/batch18_08_moonpay_open_wallet_standard.json', 'utf8'));

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 80);
}

const title = raw.title;
const slug = slugify(title);
const content = raw.content || '';
const excerpt = raw.excerpt || '';
const category = raw.category || 'PRODUCT LAUNCH';
const author = raw.author || 'Stablecoin Intelligence Editorial Team';
// New main featured — give it today's date (Mar 23) to rank 1st
const publishedAt = '2026-03-23T10:00:00.000Z';
const featured = 1;
const status = raw.status || 'published';
const source = raw.source || '';
const readTime = raw.readTime || '4 min read';

// --- STEP 1: Rotate featured slots ---
// MoonPay becomes new main (2026-03-23)
// Stripe/Tempo drops from 1st to 2nd (2026-03-22) — no change needed
// BVNK drops from 2nd to 3rd (2026-03-18) — no change needed
// HSBC/StanChart drops out of featured (was 3rd at 2026-03-17)

await sql`UPDATE articles SET featured = 0 WHERE slug = 'hsbc-and-standard-chartered-set-to-receive-hong-kongs-first-stablecoin-licens'`;
console.log('Demoted: HSBC/StanChart HK (was 3rd)');

// --- STEP 2: Check for duplicate ---
const existing = await sql`SELECT id FROM articles WHERE slug = ${slug}`;
if (existing.length > 0) {
  console.log('SKIP (already exists):', title);
  await sql.end();
  process.exit(0);
}

// --- STEP 3: Insert MoonPay article ---
await sql`
  INSERT INTO articles (
    title, slug, content, excerpt, category, author,
    "publishedAt", featured, status, image, source,
    "readTime", layout, "viewCount", "likeCount", "commentCount",
    "createdAt", "updatedAt"
  ) VALUES (
    ${title}, ${slug}, ${content}, ${excerpt}, ${category}, ${author},
    ${publishedAt}, ${featured}, ${status}, ${CDN_URL}, ${source},
    ${readTime}, ${'standard'}, ${0}, ${0}, ${0},
    ${new Date()}, ${new Date()}
  )
`;
console.log('INSERTED [featured=1]:', title);

// --- STEP 4: Verify final featured order ---
const rows = await sql`SELECT title, "publishedAt", featured FROM articles WHERE featured = 1 ORDER BY "publishedAt" DESC`;
console.log('\n=== FINAL FEATURED ARTICLES ===');
rows.forEach((r, i) => {
  console.log(`${i+1}. [${new Date(r.publishedAt).toISOString().slice(0,10)}] ${r.title}`);
});

await sql.end();

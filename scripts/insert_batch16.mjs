import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
dotenv.config({ path: '/home/ubuntu/stablecoinintel/.env' });

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const { default: postgres } = await import('/home/ubuntu/stablecoinintel/node_modules/postgres/src/index.js');
const sql = postgres(process.env.POSTGRES_URL, { ssl: 'require' });

// CDN URL map: local image filename -> CDN URL
const cdnMap = {
  'batch16_01_hsbc_stanchart_hk_licenses.png': 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/hsbc_stanchart_hk_license_v2_88a1f98c.png',
  'batch16_02_occ_genius_rulemaking.png':       'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/02_occ_genius_framework_a5e425b3.png',
  'batch16_03_mastercard_crypto_partners.png':  'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/03_mastercard_crypto_partners_58d9059c.png',
  'batch16_04_gibson_dunn_stablecoin_guide.png':'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/04_gibson_dunn_stablecoin_guide_1db17c7a.png',
  'batch16_05_wells_fargo_wfusd.png':           'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/05_wells_fargo_wfusd_e055d777.png',
  'batch16_06_boe_stablecoin_cap.png':          'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/06_boe_stablecoin_cap_166f4bff.png',
  'batch16_07_alsobrooks_tillis_clarity.png':   'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/07_alsobrooks_tillis_clarity_816071f2.png',
  'batch16_08_oil_forecast_reassessment.png':   'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/08_oil_forecast_reassessment_abd07b5b.png',
  'batch16_09_iran_war_markets_resilient.png':  'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/09_iran_war_markets_resilient_e09ace70.png',
  'batch16_10_gold_silver_mid_march.png':       'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/10_gold_silver_mid_march_0e3920ed.png',
};

function generateSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 80);
}

const articleFiles = [
  'batch16_01_hsbc_stanchart_hk_licenses.json',
  'batch16_02_occ_genius_rulemaking.json',
  'batch16_03_mastercard_crypto_partners.json',
  'batch16_04_gibson_dunn_stablecoin_guide.json',
  'batch16_05_wells_fargo_wfusd.json',
  'batch16_06_boe_stablecoin_cap.json',
  'batch16_07_alsobrooks_tillis_clarity.json',
  'batch16_08_oil_forecast_reassessment.json',
  'batch16_09_iran_war_markets_resilient.json',
  'batch16_10_gold_silver_mid_march.json',
];

let inserted = 0;
let skipped = 0;

for (const filename of articleFiles) {
  const raw = JSON.parse(readFileSync(`/home/ubuntu/batch16/articles/${filename}`, 'utf8'));
  
  // Resolve CDN image URL from the image path in the JSON
  const imgFilename = raw.image ? raw.image.split('/').pop() : null;
  const cdnUrl = imgFilename ? cdnMap[imgFilename] : null;
  
  if (!cdnUrl) {
    console.error(`WARNING: No CDN URL found for ${filename} (image: ${raw.image})`);
  }

  const slug = raw.slug || generateSlug(raw.title);
  
  // Check if slug already exists
  const existing = await sql`SELECT id FROM articles WHERE slug = ${slug}`;
  if (existing.length > 0) {
    console.log(`SKIP (exists): ${slug}`);
    skipped++;
    continue;
  }

  const excerpt = raw.excerpt || raw.content?.substring(0, 300) || '';
  const readTime = raw.readTime || Math.ceil((raw.content || '').split(' ').length / 200) + ' min read';

  await sql`
    INSERT INTO articles (
      title, slug, content, excerpt, category, author,
      "publishedAt", featured, status, image, source,
      "readTime", layout, "viewCount", "likeCount", "commentCount",
      "createdAt", "updatedAt"
    ) VALUES (
      ${raw.title},
      ${slug},
      ${raw.content || ''},
      ${excerpt},
      ${raw.category || 'MARKET NEWS'},
      ${raw.author || 'Stablecoin Intelligence Editorial'},
      ${new Date(raw.publishedAt)},
      ${0},
      ${'published'},
      ${cdnUrl || ''},
      ${raw.source || ''},
      ${readTime},
      ${raw.layout || 'standard'},
      ${0},
      ${0},
      ${0},
      ${new Date()},
      ${new Date()}
    )
  `;
  
  console.log(`INSERTED: [${raw.publishedAt.substring(0,10)}] ${raw.title}`);
  console.log(`  slug: ${slug}`);
  console.log(`  image: ${cdnUrl}`);
  inserted++;
}

console.log(`\nDone. Inserted: ${inserted}, Skipped: ${skipped}`);
await sql.end();

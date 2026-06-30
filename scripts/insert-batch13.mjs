import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));

const CDN_BASE = 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H';

// Map article filename -> CDN image URL
const IMAGE_MAP = {
  'batch13_01_sofi_mastercard_stablecoin.json':     `${CDN_BASE}/01_sofi_mastercard_stablecoin_settlement_a080184e.png`,
  'batch13_02_wirex_agents_ai_cards.json':           `${CDN_BASE}/02_wirex_ai_agent_stablecoin_cards_d51166c2.png`,
  'batch13_03_rhythmic_stablecoin_rewards.json':     `${CDN_BASE}/03_rhythmic_stablecoin_rewards_funding_ae21c638.png`,
  'batch13_04_sony_bank_jpyc.json':                  `${CDN_BASE}/04_sony_bank_jpyc_yen_stablecoin_d41848ed.png`,
  'batch13_05_morgan_stanley_crypto_charter.json':   `${CDN_BASE}/05_morgan_stanley_crypto_trust_charter_c46bd684.png`,
  'batch13_06_occ_whitelabel_restrictions.json':     `${CDN_BASE}/06_occ_whitlabel_stablecoin_restrictions_26b3a7a6.png`,
  'batch13_07_tokenized_trading_infrastructure.json':`${CDN_BASE}/07_wisdomtree_bitgo_kraken_tokenized_trading_bd6550e8.png`,
  'batch13_08_blackrock_tokenization.json':          `${CDN_BASE}/08_blackrock_samara_cohen_public_blockchain_dcbbfc20.png`,
  'batch13_09_x402_erc8004_ai_stack.json':           `${CDN_BASE}/09_x402_erc8004_ai_agent_stack_a6fc1f4b.png`,
  'batch13_10_goldman_oil_hormuz.json':              `${CDN_BASE}/10_goldman_oil_forecast_hormuz_54873cb0.png`,
  'batch13_11_march_macro_calendar.json':            `${CDN_BASE}/11_march_2026_macro_calendar_158473cb.png`,
  'batch13_12_ylg_gold_6000_target.json':            `${CDN_BASE}/12_ylg_gold_6000_nuclear_escalation_23595e29.png`,
};

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

async function main() {
  const connStr = process.env.POSTGRES_URL;
  if (!connStr) throw new Error('POSTGRES_URL not set');

  const client = new pg.Client({ connectionString: connStr });
  await client.connect();
  console.log('Connected to database');

  const articlesDir = '/home/ubuntu/upload/articles_batch13';
  const files = Object.keys(IMAGE_MAP);

  let inserted = 0;
  let skipped = 0;

  for (const filename of files) {
    const filePath = join(articlesDir, filename);
    const raw = JSON.parse(readFileSync(filePath, 'utf-8'));

    const slug = raw.slug || slugify(raw.title);
    const imageUrl = IMAGE_MAP[filename];

    // Check if slug already exists
    const existing = await client.query('SELECT id FROM articles WHERE slug = $1', [slug]);
    if (existing.rows.length > 0) {
      console.log(`  SKIP (exists): ${slug}`);
      skipped++;
      continue;
    }

    await client.query(
      `INSERT INTO articles 
        (title, slug, excerpt, content, category, author, "publishedAt", image, featured, status, source, "readTime", "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW(),NOW())`,
      [
        raw.title,
        slug,
        raw.excerpt || '',
        raw.content || '',
        raw.category || 'stablecoins',
        raw.author || 'Stablecoin Intelligence Editorial',
        raw.publishedAt ? new Date(raw.publishedAt) : new Date(),
        imageUrl,
        raw.featured ? 1 : 0,
        raw.status || 'published',
        raw.source || null,
        raw.readTime || 5,
      ]
    );

    console.log(`  INSERTED: ${slug}`);
    inserted++;
  }

  await client.end();
  console.log(`\nDone. Inserted: ${inserted}, Skipped: ${skipped}`);
}

main().catch(err => { console.error(err); process.exit(1); });

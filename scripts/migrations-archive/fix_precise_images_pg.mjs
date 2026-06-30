import pg from "pg";
const { Client } = pg;

const client = new Client({ connectionString: process.env.POSTGRES_URL });

async function main() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  // Fix by exact ID - only the batch27 articles
  const updates = [
    // ID 220: CLARITY Act Clears Senate Banking Committee Markup (batch27)
    { id: 220, image: '/manus-storage/batch27_01_clarity_act_markup_493b1876.png' },
    // ID 229: Korea Gold Exchange (batch27)
    { id: 229, image: '/manus-storage/batch27_10_korea_kgold_eee35708.png' },
    // ID 230: RedotPay Plugs 7M Users (batch27)
    { id: 230, image: '/manus-storage/batch27_11_redotpay_tempo_15f3c442.png' },
  ];

  // Also revert the accidentally updated articles back to their original images
  const reverts = [
    // ID 130: White House and Senate Reach Agreement (batch26/earlier) - restore original
    { id: 130, image: 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/article-images/01_clarity_act_yield_agreement_a3650a18.webp' },
    // ID 173: RedotPay Launches Scan to Pay with VietQR (earlier) - restore original
    { id: 173, image: 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/05_redotpay_vietqr_5c21ad81.webp' },
  ];

  console.log("\n=== Fixing batch27 articles ===");
  for (const { id, image } of updates) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE id = $2 RETURNING id, title`,
      [image, id]
    );
    if (result.rows.length > 0) {
      console.log(`✓ Updated ID ${id}: ${result.rows[0].title.substring(0, 60)}`);
      console.log(`  → ${image}`);
    } else {
      console.log(`✗ NOT FOUND: ID ${id}`);
    }
  }

  console.log("\n=== Reverting accidentally changed articles ===");
  for (const { id, image } of reverts) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE id = $2 RETURNING id, title`,
      [image, id]
    );
    if (result.rows.length > 0) {
      console.log(`✓ Reverted ID ${id}: ${result.rows[0].title.substring(0, 60)}`);
    }
  }

  // Final verification - show featured articles
  const featured = await client.query(
    `SELECT id, title, image, featured FROM articles WHERE featured > 0 ORDER BY featured DESC`
  );
  console.log("\n=== Featured articles ===");
  for (const row of featured.rows) {
    console.log(`[${row.featured}] ID ${row.id}: ${row.title.substring(0, 55)}`);
    console.log(`  ${row.image}`);
  }

  // Show all batch27 articles
  const batch27 = await client.query(
    `SELECT id, title, image FROM articles WHERE id >= 220 AND id <= 231 ORDER BY id`
  );
  console.log("\n=== Batch27 articles (IDs 220-231) ===");
  for (const row of batch27.rows) {
    const ok = row.image && row.image.includes('/manus-storage/') ? '✓' : '?';
    console.log(`${ok} ID ${row.id}: ${row.title.substring(0, 55)}`);
    console.log(`  ${row.image}`);
  }

  await client.end();
}

main().catch(console.error);

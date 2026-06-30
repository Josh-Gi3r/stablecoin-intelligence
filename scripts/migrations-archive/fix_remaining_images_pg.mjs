import pg from "pg";
const { Client } = pg;

const client = new Client({ connectionString: process.env.POSTGRES_URL });

async function main() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  // First, find the actual slugs for the 3 missing articles
  const search = await client.query(
    `SELECT id, title, slug, image FROM articles WHERE 
      title ILIKE '%clarity act%' OR 
      title ILIKE '%korea gold%' OR 
      title ILIKE '%redotpay%'
    ORDER BY title`
  );
  
  console.log("Found articles:");
  for (const row of search.rows) {
    console.log(`  ID ${row.id}: ${row.title.substring(0, 70)}`);
    console.log(`    slug: ${row.slug}`);
    console.log(`    image: ${row.image}`);
  }

  // Update by ID
  const updates = [
    // CLARITY Act - update to new webdev URL
    { title: 'clarity act', image: '/manus-storage/batch27_01_clarity_act_markup_493b1876.png' },
    // Korea Gold Exchange
    { title: 'korea gold', image: '/manus-storage/batch27_10_korea_kgold_eee35708.png' },
    // RedotPay
    { title: 'redotpay', image: '/manus-storage/batch27_11_redotpay_tempo_15f3c442.png' },
  ];

  for (const { title, image } of updates) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE title ILIKE $2 RETURNING id, title`,
      [image, `%${title}%`]
    );
    if (result.rows.length > 0) {
      console.log(`\n✓ Updated: ${result.rows[0].title.substring(0, 60)}`);
      console.log(`  → ${image}`);
    } else {
      console.log(`\n✗ NOT FOUND: ${title}`);
    }
  }

  // Final verification - show all batch27 articles with their images
  const all = await client.query(
    `SELECT title, image FROM articles WHERE "publishedAt" >= '2026-05-07' ORDER BY "publishedAt" DESC`
  );
  console.log("\n=== All recent articles and their images ===");
  for (const row of all.rows) {
    const imgOk = row.image && row.image.includes('batch27') ? '✓' : '?';
    console.log(`${imgOk} ${row.title.substring(0, 55)}`);
    console.log(`  ${row.image || 'NO IMAGE'}`);
  }

  await client.end();
}

main().catch(console.error);

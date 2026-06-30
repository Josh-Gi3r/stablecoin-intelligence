/**
 * check_and_fix_featured.mjs — Check ALL featured articles and fix them
 */
import mysql from 'mysql2/promise';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) { console.error('DATABASE_URL not set'); process.exit(1); }

async function main() {
  const conn = await mysql.createConnection(DATABASE_URL);

  // Show ALL featured articles (not just top 3)
  const [all] = await conn.execute(
    'SELECT id, featured, slug, LEFT(title,90) as title FROM articles WHERE featured > 0 ORDER BY featured DESC, id DESC LIMIT 20'
  );
  console.log(`=== ALL FEATURED (${all.length}) ===`);
  for (const r of all) {
    console.log(`  [${r.featured}] id=${r.id} ${r.title}`);
  }

  // Demote ALL to 0
  const [d] = await conn.execute('UPDATE articles SET featured = 0 WHERE featured > 0');
  console.log(`\nDemoted ${d.affectedRows} articles to 0`);

  // Find Xi-Trump article
  const [xt] = await conn.execute(
    "SELECT id, slug, LEFT(title,80) as title FROM articles WHERE title LIKE '%Xi%Trump%' OR title LIKE '%Xi-Trump%' ORDER BY id DESC LIMIT 3"
  );
  console.log('\nXi-Trump candidates:');
  for (const r of xt) console.log(`  id=${r.id} ${r.title}`);

  // Find CLARITY Act article
  const [ca] = await conn.execute(
    "SELECT id, slug, LEFT(title,80) as title FROM articles WHERE title LIKE '%CLARITY Act%' AND title LIKE '%Senate%' ORDER BY id DESC LIMIT 3"
  );
  console.log('\nCLARITY Act candidates:');
  for (const r of ca) console.log(`  id=${r.id} ${r.title}`);

  // Find Circle Agent Stack article
  const [cir] = await conn.execute(
    "SELECT id, slug, LEFT(title,80) as title FROM articles WHERE title LIKE '%Circle%Agent%' OR title LIKE '%ARC Token%' ORDER BY id DESC LIMIT 3"
  );
  console.log('\nCircle Agent Stack candidates:');
  for (const r of cir) console.log(`  id=${r.id} ${r.title}`);

  if (xt.length === 0) { console.error('ERROR: Xi-Trump article not found!'); await conn.end(); process.exit(1); }
  if (ca.length === 0) { console.error('ERROR: CLARITY Act article not found!'); await conn.end(); process.exit(1); }
  if (cir.length === 0) { console.error('ERROR: Circle Agent Stack article not found!'); await conn.end(); process.exit(1); }

  // Set featured values using IDs directly
  const xiId = xt[0].id;
  const caId = ca[0].id;
  const cirId = cir[0].id;

  await conn.execute('UPDATE articles SET featured = 3 WHERE id = ?', [xiId]);
  await conn.execute('UPDATE articles SET featured = 2 WHERE id = ?', [caId]);
  await conn.execute('UPDATE articles SET featured = 1 WHERE id = ?', [cirId]);

  console.log(`\nSet: featured=3 → id=${xiId}, featured=2 → id=${caId}, featured=1 → id=${cirId}`);

  // Final verify
  const [final] = await conn.execute(
    'SELECT id, featured, LEFT(title,80) as title FROM articles WHERE featured > 0 ORDER BY featured DESC'
  );
  console.log('\n=== FINAL FEATURED ===');
  for (const r of final) console.log(`  [${r.featured}] id=${r.id} ${r.title}`);

  await conn.end();
}

main().catch(e => { console.error(e.message); process.exit(1); });

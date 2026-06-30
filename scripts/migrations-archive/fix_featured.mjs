/**
 * fix_featured.mjs — Directly fix the featured article assignments:
 *   featured=3 → Xi-Trump Summit (hero)
 *   featured=2 → CLARITY Act
 *   featured=1 → Circle Agent Stack
 *   featured=0 → everything else
 */
import mysql from 'mysql2/promise';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) { console.error('DATABASE_URL not set'); process.exit(1); }

async function main() {
  const conn = await mysql.createConnection(DATABASE_URL);

  // Step 1: Show all currently featured articles
  const [current] = await conn.execute(
    'SELECT id, featured, LEFT(title,80) as title, slug FROM articles WHERE featured > 0 ORDER BY featured DESC'
  );
  console.log('=== CURRENT FEATURED ===');
  for (const r of current) {
    console.log(`  [${r.featured}] id=${r.id} ${r.title}`);
  }

  // Step 2: Demote ALL featured to 0
  const [demote] = await conn.execute('UPDATE articles SET featured = 0 WHERE featured > 0');
  console.log(`\nDemoted ${demote.affectedRows} articles to featured=0`);

  // Step 3: Set Xi-Trump as featured=3 (hero)
  const [r3] = await conn.execute(
    "UPDATE articles SET featured = 3 WHERE slug LIKE '%xi-trump%' OR title LIKE '%Xi-Trump%' OR title LIKE '%Xi Trump%' ORDER BY id DESC LIMIT 1"
  );
  console.log(`Set featured=3 (Xi-Trump): ${r3.affectedRows} rows affected`);

  // Step 4: Set CLARITY Act as featured=2
  const [r2] = await conn.execute(
    "UPDATE articles SET featured = 2 WHERE slug LIKE '%clarity-act%' AND featured = 0 ORDER BY id DESC LIMIT 1"
  );
  console.log(`Set featured=2 (CLARITY Act): ${r2.affectedRows} rows affected`);

  // Step 5: Set Circle Agent Stack as featured=1
  const [r1] = await conn.execute(
    "UPDATE articles SET featured = 1 WHERE (slug LIKE '%circle%agent%' OR slug LIKE '%arc-token%') AND featured = 0 ORDER BY id DESC LIMIT 1"
  );
  console.log(`Set featured=1 (Circle Agent Stack): ${r1.affectedRows} rows affected`);

  // Step 6: Verify
  const [verify] = await conn.execute(
    'SELECT id, featured, LEFT(title,80) as title, slug FROM articles WHERE featured > 0 ORDER BY featured DESC'
  );
  console.log('\n=== FINAL FEATURED ===');
  for (const r of verify) {
    console.log(`  [${r.featured}] id=${r.id} ${r.title}`);
  }

  if (verify.length !== 3) {
    console.error(`\nWARNING: Expected 3 featured articles, got ${verify.length}`);
  } else {
    console.log('\nAll 3 featured articles set correctly.');
  }

  await conn.end();
}

main().catch(e => { console.error(e); process.exit(1); });

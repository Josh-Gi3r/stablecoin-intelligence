/**
 * fix_featured_pg.mjs — Fix featured article assignments in PostgreSQL
 * Uses POSTGRES_URL (the actual database the server uses via Drizzle)
 */
import pg from 'pg';
const { Client } = pg;

const POSTGRES_URL = process.env.POSTGRES_URL;
if (!POSTGRES_URL) { console.error('POSTGRES_URL not set'); process.exit(1); }

async function main() {
  const client = new Client({ connectionString: POSTGRES_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();

  // Show ALL currently featured articles
  const { rows: current } = await client.query(
    `SELECT id, featured, slug, LEFT(title, 90) as title FROM articles WHERE featured > 0 ORDER BY featured DESC, id DESC LIMIT 20`
  );
  console.log(`=== CURRENT FEATURED (${current.length}) ===`);
  for (const r of current) {
    console.log(`  [${r.featured}] id=${r.id} ${r.title}`);
  }

  // Demote ALL to 0
  const demote = await client.query('UPDATE articles SET featured = 0 WHERE featured > 0');
  console.log(`\nDemoted ${demote.rowCount} articles to 0`);

  // Find Xi-Trump article
  const { rows: xt } = await client.query(
    `SELECT id, LEFT(title,80) as title FROM articles WHERE title ILIKE '%Xi%Trump%' ORDER BY id DESC LIMIT 3`
  );
  console.log('\nXi-Trump candidates:');
  for (const r of xt) console.log(`  id=${r.id} ${r.title}`);

  // Find CLARITY Act article
  const { rows: ca } = await client.query(
    `SELECT id, LEFT(title,80) as title FROM articles WHERE title ILIKE '%CLARITY Act%' AND title ILIKE '%Senate%' ORDER BY id DESC LIMIT 3`
  );
  console.log('\nCLARITY Act candidates:');
  for (const r of ca) console.log(`  id=${r.id} ${r.title}`);

  // Find Circle Agent Stack / ARC Token article
  const { rows: cir } = await client.query(
    `SELECT id, LEFT(title,80) as title FROM articles WHERE (title ILIKE '%Circle%Agent%' OR title ILIKE '%ARC Token%') ORDER BY id DESC LIMIT 3`
  );
  console.log('\nCircle Agent Stack candidates:');
  for (const r of cir) console.log(`  id=${r.id} ${r.title}`);

  if (!xt.length) { console.error('ERROR: Xi-Trump article not found!'); await client.end(); process.exit(1); }
  if (!ca.length) { console.error('ERROR: CLARITY Act article not found!'); await client.end(); process.exit(1); }
  if (!cir.length) { console.error('ERROR: Circle Agent Stack article not found!'); await client.end(); process.exit(1); }

  const xiId = xt[0].id;
  const caId = ca[0].id;
  const cirId = cir[0].id;

  await client.query('UPDATE articles SET featured = 3 WHERE id = $1', [xiId]);
  await client.query('UPDATE articles SET featured = 2 WHERE id = $1', [caId]);
  await client.query('UPDATE articles SET featured = 1 WHERE id = $1', [cirId]);

  console.log(`\nSet: featured=3 → id=${xiId}, featured=2 → id=${caId}, featured=1 → id=${cirId}`);

  // Final verify
  const { rows: final } = await client.query(
    `SELECT id, featured, LEFT(title,80) as title FROM articles WHERE featured > 0 ORDER BY featured DESC`
  );
  console.log('\n=== FINAL FEATURED ===');
  for (const r of final) console.log(`  [${r.featured}] id=${r.id} ${r.title}`);

  await client.end();
}

main().catch(e => { console.error(e.message); process.exit(1); });

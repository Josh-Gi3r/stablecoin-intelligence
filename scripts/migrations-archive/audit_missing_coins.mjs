import pg from 'pg';
const { Client } = pg;
const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

// Check column names first
const cols = await client.query(`
  SELECT column_name FROM information_schema.columns 
  WHERE table_name = 'publicStablecoins' ORDER BY ordinal_position
`);
console.log('Columns:', cols.rows.map(r => r.column_name).join(', '));

// Check if crown-brlv exists
const r1 = await client.query(`
  SELECT ticker, name FROM "publicStablecoins" 
  WHERE LOWER(ticker) LIKE '%brlv%' OR LOWER(name) LIKE '%crown%'
`);
console.log('\nCrown BRLV in DB:', r1.rows);

// Total stablecoins
const r2 = await client.query('SELECT COUNT(*) FROM "publicStablecoins"');
console.log('\nTotal stablecoins in DB:', r2.rows[0].count);

// Check sources
const r3 = await client.query('SELECT DISTINCT source FROM "publicStablecoins" LIMIT 20');
console.log('\nData sources:', r3.rows.map(r => r.source));

// Check if there's an excluded list
const r4 = await client.query('SELECT COUNT(*) FROM "publicStablecoins" WHERE excluded = true');
console.log('\nExcluded coins:', r4.rows[0].count);

// Check how many are from seed vs live sync
const r5 = await client.query(`
  SELECT source, COUNT(*) as count FROM "publicStablecoins" GROUP BY source ORDER BY count DESC
`);
console.log('\nBreakdown by source:');
r5.rows.forEach(r => console.log(' ', r.source, ':', r.count));

// Check BRL stablecoins specifically
const r6 = await client.query(`
  SELECT ticker, name, source, excluded FROM "publicStablecoins" 
  WHERE "pegCurrency" = 'BRL' OR LOWER(name) LIKE '%brl%' OR LOWER(ticker) LIKE '%brl%'
  ORDER BY name
`);
console.log('\nBRL stablecoins in DB:');
r6.rows.forEach(r => console.log(' ', r.ticker, '-', r.name, '| source:', r.source, '| excluded:', r.excluded));

await client.end();

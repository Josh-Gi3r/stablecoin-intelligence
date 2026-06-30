import pg from 'pg';
const { Client } = pg;
const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

// Get full details of both BRLV rows
const r1 = await client.query(`
  SELECT id, ticker, name, live, "pegCurrency", continent, "backingType", 
         "marketCap", price, "coingeckoId", "defillamaId",
         "classifierResult", "pegDeviation30dBps"
  FROM "publicStablecoins" 
  WHERE ticker = 'BRLV' OR LOWER(name) LIKE '%crown brlv%'
  ORDER BY id
`);
console.log('BRLV rows:');
r1.rows.forEach(r => console.log(JSON.stringify(r, null, 2)));

// Check what the server-side filter does — look at live flag and classifierResult
// Also check how many coins are excluded by the server filter
const r2 = await client.query(`
  SELECT live, COUNT(*) FROM "publicStablecoins" GROUP BY live
`);
console.log('\nLive flag breakdown:', r2.rows);

const r3 = await client.query(`
  SELECT "classifierResult", COUNT(*) FROM "publicStablecoins" GROUP BY "classifierResult" ORDER BY count DESC LIMIT 10
`);
console.log('\nClassifier results:', r3.rows);

// Check how many have NULL continent (which would exclude from region filters)
const r4 = await client.query(`
  SELECT continent, COUNT(*) FROM "publicStablecoins" WHERE live = true GROUP BY continent ORDER BY count DESC
`);
console.log('\nLive coins by continent:', r4.rows);

// Check the server's getMergedCatalogue filter conditions
// Look at what conditions exclude coins
const r5 = await client.query(`
  SELECT COUNT(*) as total,
    COUNT(*) FILTER (WHERE live = false) as not_live,
    COUNT(*) FILTER (WHERE "classifierResult" = 'exclude') as classifier_excluded,
    COUNT(*) FILTER (WHERE "backingType" IS NULL) as no_backing_type,
    COUNT(*) FILTER (WHERE price IS NULL OR price = 0) as no_price
  FROM "publicStablecoins"
`);
console.log('\nFilter breakdown:', r5.rows[0]);

await client.end();

import pg from 'pg';
const { Client } = pg;
const client = new Client({ connectionString: process.env.POSTGRES_URL });
await client.connect();

// Find all coins with classifierResult that have accept: false but have real market caps
const r1 = await client.query(`
  SELECT ticker, name, "pegCurrency", continent, "marketCap", "coingeckoId",
         "classifierResult"::text as classifier
  FROM "publicStablecoins"
  WHERE "classifierResult" IS NOT NULL
    AND "classifierResult"::text LIKE '%"accept":false%'
  ORDER BY NULLIF(NULLIF("marketCap", ''), 'null')::NUMERIC DESC NULLS LAST
  LIMIT 50
`);

console.log('=== CLASSIFIER-REJECTED COINS (sorted by market cap) ===\n');
let totalRejectedMcap = 0;
r1.rows.forEach(r => {
  let reason = 'unknown';
  try {
    const parsed = JSON.parse(r.classifier);
    reason = parsed.reason || 'unknown';
  } catch(e) {}
  const mcap = parseFloat(r.marketCap || '0') || 0;
  totalRejectedMcap += mcap;
  if (mcap > 100000) { // Only show coins with >$100K mcap
    console.log(`${r.ticker} (${r.name}) | mcap: $${(mcap/1e6).toFixed(2)}M | peg: ${r.pegCurrency} | region: ${r.continent}`);
    console.log(`  Reason: ${reason}`);
    console.log(`  CoinGecko: ${r.coingeckoId}`);
    console.log();
  }
});

// Count by rejection reason
const r2 = await client.query(`
  SELECT 
    COUNT(*) as total_rejected,
    COUNT(*) FILTER (WHERE NULLIF(NULLIF("marketCap", ''), 'null')::NUMERIC > 1000000) as rejected_over_1m,
    COUNT(*) FILTER (WHERE NULLIF(NULLIF("marketCap", ''), 'null')::NUMERIC > 100000) as rejected_over_100k,
    COUNT(*) FILTER (WHERE NULLIF(NULLIF("marketCap", ''), 'null')::NUMERIC > 10000000) as rejected_over_10m
  FROM "publicStablecoins"
  WHERE "classifierResult"::text LIKE '%"accept":false%'
`);
console.log('=== REJECTION SUMMARY ===');
console.log('Total rejected:', r2.rows[0].total_rejected);
console.log('Rejected with >$100K mcap:', r2.rows[0].rejected_over_100k);
console.log('Rejected with >$1M mcap:', r2.rows[0].rejected_over_1m);
console.log('Rejected with >$10M mcap:', r2.rows[0].rejected_over_10m);

// Also check coins with no classifierResult at all (never checked)
const r3 = await client.query(`
  SELECT COUNT(*) as unchecked FROM "publicStablecoins" WHERE "classifierResult" IS NULL
`);
console.log('\nCoins never checked by classifier:', r3.rows[0].unchecked);

// Check how the server filters - look at getMergedCatalogue logic
// Find coins that pass the live check but fail classifier
const r4 = await client.query(`
  SELECT COUNT(*) as live_but_classifier_rejected
  FROM "publicStablecoins"
  WHERE live != 0 AND "classifierResult"::text LIKE '%"accept":false%'
`);
console.log('Live=1 but classifier rejected:', r4.rows[0].live_but_classifier_rejected);

await client.end();

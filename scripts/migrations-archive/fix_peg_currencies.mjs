/**
 * Fix pegCurrency for stablecoins that represent non-USD currencies
 * but have 'USD' stored in the DB due to incorrect data ingestion.
 * 
 * Strategy: use ticker pattern matching + name matching to infer correct currency.
 */
import pg from 'pg';
const { Client } = pg;
const c = new Client({ connectionString: process.env.POSTGRES_URL });
await c.connect();

// Explicit ticker -> currency overrides (highest priority)
const TICKER_OVERRIDES = {
  // LatAM
  'BRZ': 'BRL', 'BRLA': 'BRL', 'WBRL': 'BRL', 'BRTH': 'BRL', 'BRLX': 'BRL',
  'WARS': 'ARS', 'NARS': 'ARS', 'ARST': 'ARS',
  'MXNT': 'MXN', 'MXNC': 'MXN', 'MXNE': 'MXN',
  'CREAL': 'BRL', 'JBRL': 'BRL',
  'BBRL': 'BRL',
  'COP1': 'COP', 'COPW': 'COP',
  // Europe
  'CGBP': 'GBP', 'GBPE': 'GBP', 'JGBP': 'GBP', 'GBPX': 'GBP',
  'TRYT': 'TRY', 'TRYB': 'TRY', 'YTRYB': 'TRY', 'LIRA': 'TRY',
  'RUBX': 'RUB', 'RUBT': 'RUB',
  'DEURO': 'EUR', 'EUR0': 'EUR', 'EUROT': 'EUR', 'JEUR': 'EUR', 'JCHF': 'CHF',
  'JPLN': 'PLN', 'JSEK': 'SEK',
  // Asia
  'MYRC': 'MYR', 'JMYR': 'MYR', 'MYRX': 'MYR',
  'IDRX': 'IDR', 'IDRT': 'IDR', 'XIDR': 'IDR',
  'PHPT': 'PHP', 'JPHP': 'PHP',
  'THBT': 'THB', 'THBX': 'THB',
  'JSGD': 'SGD', 'TNSGD': 'SGD', 'XSGD': 'SGD',
  'JKRW': 'KRW', 'KRWO': 'KRW', 'KRWQ': 'KRW',
  'JCNY': 'CNY', 'AXCNH': 'CNH', 'CNHT': 'CNH',
  'JJPY': 'JPY', 'JPYC': 'JPY', 'GYEN': 'JPY',
  // Africa
  'CKES': 'KES', 'KESX': 'KES',
  'CNGN': 'NGN', 'JNGN': 'NGN', 'NGNX': 'NGN',
  'JZAR': 'ZAR', 'ZARP': 'ZAR', 'ZARX': 'ZAR',
  // Oceania
  'AUDF': 'AUD', 'JAUD': 'AUD', 'AUDX': 'AUD',
  'NZDD': 'NZD', 'NZDS': 'NZD', 'JNZD': 'NZD',
  'GOLDNZ': 'NZD', 'SILVERNZ': 'NZD',
};

// Pattern-based inference (applied to ticker if not in overrides)
function inferCurrency(ticker, name) {
  const t = ticker.toUpperCase();
  const n = (name || '').toUpperCase();
  
  // BRL patterns
  if (t.includes('BRL') || t.includes('BRZ') || n.includes('BRAZIL') || n.includes('REAL')) return 'BRL';
  // ARS patterns
  if (t.includes('ARS') || n.includes('ARGENTINA') || n.includes('PESO ARGENTIN') || n.includes('ARGENTINE PESO')) return 'ARS';
  // MXN patterns
  if (t.includes('MXN') || t.includes('MXT') || n.includes('MEXICAN') || n.includes('PESO MEXIC')) return 'MXN';
  // COP patterns
  if (t.includes('COP') || n.includes('COLOMBIAN')) return 'COP';
  // TRY patterns
  if (t.includes('TRY') || t.includes('LIRA') || n.includes('TURKISH') || n.includes('LIRA')) return 'TRY';
  // RUB patterns
  if (t.includes('RUB') || n.includes('RUBLE') || n.includes('RUSSIAN')) return 'RUB';
  // GBP patterns
  if (t.includes('GBP') || t.includes('POUND') || n.includes('BRITISH POUND') || n.includes('STERLING')) return 'GBP';
  // PLN patterns
  if (t.includes('PLN') || n.includes('POLISH') || n.includes('ZLOTY')) return 'PLN';
  // SEK patterns
  if (t.includes('SEK') || n.includes('SWEDISH') || n.includes('KRONA')) return 'SEK';
  // IDR patterns
  if (t.includes('IDR') || t.includes('RUPIAH') || n.includes('INDONESIAN') || n.includes('RUPIAH')) return 'IDR';
  // PHP patterns
  if (t.includes('PHP') || t.includes('PESO') || n.includes('PHILIPPINE') || n.includes('PHILIPPIN')) return 'PHP';
  // THB patterns
  if (t.includes('THB') || t.includes('BAHT') || n.includes('THAI') || n.includes('BAHT')) return 'THB';
  // MYR patterns
  if (t.includes('MYR') || t.includes('RINGGIT') || n.includes('MALAYSIA') || n.includes('RINGGIT')) return 'MYR';
  // KRW patterns
  if (t.includes('KRW') || t.includes('WON') || n.includes('KOREAN') || n.includes('SOUTH KOREA')) return 'KRW';
  // NGN patterns
  if (t.includes('NGN') || t.includes('NAIRA') || n.includes('NIGERIA') || n.includes('NAIRA')) return 'NGN';
  // KES patterns
  if (t.includes('KES') || t.includes('SHILLING') || n.includes('KENYAN') || n.includes('SHILLING')) return 'KES';
  // ZAR patterns
  if (t.includes('ZAR') || t.includes('RAND') || n.includes('SOUTH AFRICA') || n.includes('RAND')) return 'ZAR';
  // AUD patterns
  if (t.includes('AUD') || n.includes('AUSTRALIAN')) return 'AUD';
  // NZD patterns
  if (t.includes('NZD') || n.includes('NEW ZEALAND')) return 'NZD';
  // SGD patterns
  if (t.includes('SGD') || n.includes('SINGAPORE')) return 'SGD';
  // CNY/CNH patterns
  if (t.includes('CNH') || t.includes('CNY') || n.includes('CHINESE') || n.includes('YUAN') || n.includes('RENMINBI')) return 'CNH';
  // JPY patterns
  if (t.includes('JPY') || t.includes('YEN') || n.includes('JAPANESE') || n.includes('YEN')) return 'JPY';
  
  return null; // Can't infer
}

// Get all stablecoins with pegCurrency = 'USD'
const all = await c.query(`SELECT id, name, ticker, "pegCurrency", continent FROM "publicStablecoins" WHERE "pegCurrency" = 'USD' ORDER BY continent, ticker`);
console.log(`Found ${all.rows.length} stablecoins with pegCurrency = 'USD'`);

let fixed = 0, skipped = 0;
const updates = [];

for (const row of all.rows) {
  const ticker = (row.ticker || '').toUpperCase();
  
  // Check explicit override first
  let newCurrency = TICKER_OVERRIDES[ticker];
  
  // Then try pattern inference
  if (!newCurrency) {
    newCurrency = inferCurrency(ticker, row.name);
  }
  
  if (newCurrency && newCurrency !== 'USD') {
    updates.push({ id: row.id, ticker: row.ticker, name: row.name, old: row.pegCurrency, new: newCurrency, continent: row.continent });
  } else {
    skipped++;
  }
}

console.log(`\nWill update ${updates.length} stablecoins, skip ${skipped} (genuinely USD-pegged)`);
console.log('\nUpdates:');
updates.forEach(u => console.log(`  ${u.continent} | ${u.ticker} | ${u.name} -> ${u.new}`));

// Apply updates
for (const u of updates) {
  await c.query(`UPDATE "publicStablecoins" SET "pegCurrency" = $1, "updatedAt" = NOW() WHERE id = $2`, [u.new, u.id]);
  fixed++;
}

console.log(`\nFixed ${fixed} stablecoins`);

// Verify
const check = await c.query(`SELECT "pegCurrency", COUNT(*) as cnt FROM "publicStablecoins" GROUP BY "pegCurrency" ORDER BY cnt DESC LIMIT 15`);
console.log('\nCurrency distribution after fix:');
check.rows.forEach(r => console.log(`  ${r.pegCurrency}: ${r.cnt}`));

await c.end();

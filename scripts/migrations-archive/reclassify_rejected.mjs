/**
 * Re-run the updated classifier against all coins that were previously rejected
 * but are still live=1 in the DB. Updates classifierResult and pegCurrency.
 *
 * Uses the same logic as the updated classifier.ts but runs as a standalone
 * Node.js script so we don't need to compile TypeScript.
 */
import pg from 'pg';
const { Client } = pg;

const POSTGRES_URL = process.env.POSTGRES_URL;
if (!POSTGRES_URL) throw new Error('POSTGRES_URL not set');

const client = new Client({ connectionString: POSTGRES_URL });
await client.connect();

// ── Ticker-based peg currency inference (mirrors classifier.ts) ──────────────
function inferPegCurrencyFromTicker(ticker, name) {
  const t = ticker.toUpperCase();
  const n = (name || '').toUpperCase();
  const combined = `${t} ${n}`;

  if (t === 'USDT' || t === 'USDC' || t === 'BUSD' || t === 'DAI' || t === 'TUSD' ||
      combined.includes('USD') || combined.includes('DOLLAR')) return 'USD';
  if (combined.includes('BRL') || combined.includes('BRZ') || combined.includes('REAL') ||
      combined.includes('BRAZILIAN') || combined.includes('BRASIL') || combined.includes('BRAZIL')) return 'BRL';
  if (combined.includes('EUR') || combined.includes('EURO')) return 'EUR';
  if (combined.includes('GBP') || combined.includes('POUND') || combined.includes('STERLING') ||
      combined.includes('BRITISH')) return 'GBP';
  if (combined.includes('JPY') || combined.includes('YEN') || combined.includes('JAPAN')) return 'JPY';
  if (combined.includes('SGD') || combined.includes('SINGAPORE')) return 'SGD';
  if (combined.includes('CHF') || combined.includes('FRANC') || combined.includes('SWISS')) return 'CHF';
  if (combined.includes('MXN') || combined.includes('MEXICAN') || combined.includes('PESO')) return 'MXN';
  if (combined.includes('ARS') || combined.includes('ARGENTIN')) return 'ARS';
  if (combined.includes('KRW') || combined.includes('WON') || combined.includes('KOREA')) return 'KRW';
  if (combined.includes('IDR') || combined.includes('RUPIAH') || combined.includes('INDONESI')) return 'IDR';
  if (combined.includes('PHP') || combined.includes('PHILIPPINE')) return 'PHP';
  if (combined.includes('THB') || combined.includes('BAHT') || combined.includes('THAI')) return 'THB';
  if (combined.includes('MYR') || combined.includes('RINGGIT') || combined.includes('MALAY')) return 'MYR';
  if (combined.includes('NGN') || combined.includes('NAIRA') || combined.includes('NIGERI')) return 'NGN';
  if (combined.includes('KES') || combined.includes('SHILLING') || combined.includes('KENYA')) return 'KES';
  if (combined.includes('ZAR') || combined.includes('RAND') || combined.includes('SOUTH AFRIC')) return 'ZAR';
  if (combined.includes('TRY') || combined.includes('LIRA') || combined.includes('TURKISH')) return 'TRY';
  if (combined.includes('CAD') || combined.includes('CANADIAN')) return 'CAD';
  if (combined.includes('AUD') || combined.includes('AUSTRALIAN')) return 'AUD';
  if (combined.includes('NZD') || combined.includes('NEW ZEALAND')) return 'NZD';
  if (combined.includes('HKD') || combined.includes('HONG KONG')) return 'HKD';
  if (combined.includes('TWD') || combined.includes('TAIWAN')) return 'TWD';
  if (combined.includes('INR') || combined.includes('RUPEE') || combined.includes('INDIA')) return 'INR';
  if (combined.includes('AED') || combined.includes('DIRHAM') || combined.includes('EMIRATI')) return 'AED';
  if (combined.includes('SAR') || combined.includes('RIYAL') || combined.includes('SAUDI')) return 'SAR';
  if (combined.includes('EGP') || combined.includes('EGYPTIAN')) return 'EGP';
  if (combined.includes('COP') || combined.includes('COLOMBI')) return 'COP';
  if (combined.includes('CLP') || combined.includes('CHIL')) return 'CLP';
  if (combined.includes('CNY') || combined.includes('CNH') || combined.includes('YUAN') ||
      combined.includes('RENMINBI') || combined.includes('CHINESE')) return 'CNH';
  if (combined.includes('RUB') || combined.includes('RUBLE') || combined.includes('RUSSIAN')) return 'RUB';
  if (combined.includes('UAH') || combined.includes('HRYVNIA') || combined.includes('UKRAIN')) return 'UAH';
  return null;
}

const ACCEPTED_PEG_CURRENCIES = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CNY', 'CNH', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD',
  'BRL', 'MXN', 'ARS', 'CLP', 'COP', 'PEN',
  'INR', 'IDR', 'PHP', 'THB', 'VND', 'MYR',
  'TRY', 'ZAR', 'NGN', 'KES', 'EGP', 'AED', 'SAR',
  'KRW', 'TWD', 'RUB', 'UAH',
]);

const REJECTED_MECHANISMS = ['commodity-backed'];

// Get all coins with classifier rejection reason related to peg currency or market cap
const { rows } = await client.query(`
  SELECT id, ticker, name, "coingeckoId", "pegCurrency", "marketCap", "classifierResult"
  FROM "publicStablecoins"
  WHERE live = 1
    AND "classifierResult" IS NOT NULL
    AND (
      "classifierResult"::text LIKE '%No identifiable peg currency%'
      OR "classifierResult"::text LIKE '%No market cap data%'
      OR "classifierResult"::text LIKE '%No backing mechanism%'
    )
  ORDER BY "marketCap" DESC NULLS LAST
`);

console.log(`Found ${rows.length} coins to re-evaluate`);

let accepted = 0;
let stillRejected = 0;
let skipped = 0;

for (const row of rows) {
  const ticker = (row.ticker || '').toUpperCase();
  const name = row.name || '';
  const classifierResult = row.classifierResult || {};
  const rejectionReason = classifierResult.reason || '';

  // Try to infer peg currency
  const inferredCurrency = inferPegCurrencyFromTicker(ticker, name);

  // Check if commodity-backed (should stay rejected)
  const pegMechanism = classifierResult.pegMechanism || '';
  if (REJECTED_MECHANISMS.some(m => pegMechanism.toLowerCase().includes(m))) {
    skipped++;
    continue;
  }

  // Check market cap
  const mcap = parseFloat(row.marketCap) || 0;
  if (mcap < 100000) {
    skipped++;
    continue;
  }

  // If we can infer a valid peg currency, accept the coin
  const effectiveCurrency = inferredCurrency || row.pegCurrency;
  if (effectiveCurrency && ACCEPTED_PEG_CURRENCIES.has(effectiveCurrency)) {
    const newResult = {
      ...classifierResult,
      accept: true,
      reason: `Accepted via ticker inference: ${effectiveCurrency} stablecoin (DefiLlama not indexed)`,
      source: 'classifier',
      pegCurrency: effectiveCurrency,
      checkedAt: new Date().toISOString(),
    };

    await client.query(`
      UPDATE "publicStablecoins"
      SET "classifierResult" = $1,
          "pegCurrency" = $2,
          "updatedAt" = NOW()
      WHERE id = $3
    `, [JSON.stringify(newResult), effectiveCurrency, row.id]);

    console.log(`✅ ACCEPTED: ${ticker} (${name}) → ${effectiveCurrency} | mcap: $${Math.round(mcap).toLocaleString()}`);
    accepted++;
  } else {
    console.log(`⏭️  STILL REJECTED: ${ticker} (${name}) — cannot infer currency | reason: ${rejectionReason}`);
    stillRejected++;
  }
}

console.log(`\n=== RESULTS ===`);
console.log(`Accepted: ${accepted}`);
console.log(`Still rejected (no currency inference): ${stillRejected}`);
console.log(`Skipped (commodity/low mcap): ${skipped}`);

await client.end();

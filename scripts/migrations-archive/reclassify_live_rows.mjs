/**
 * Re-run classifier on live=1 rows that have accept:false in classifierResult.
 * These are the rows actually served by getMergedCatalogue.
 */
import pg from 'pg';
const { Client } = pg;

const POSTGRES_URL = process.env.POSTGRES_URL;
if (!POSTGRES_URL) throw new Error('POSTGRES_URL not set');

const client = new Client({ connectionString: POSTGRES_URL });
await client.connect();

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

// Target ONLY live=1 rows with accept:false
const { rows } = await client.query(`
  SELECT id, ticker, name, "coingeckoId", "pegCurrency", "marketCap", "classifierResult"::text as cr_text
  FROM "publicStablecoins"
  WHERE live = 1
    AND "classifierResult"::text LIKE '%"accept":false%'
  ORDER BY "marketCap" DESC NULLS LAST
`);

console.log(`Found ${rows.length} live=1 coins with accept:false to re-evaluate`);

let accepted = 0;
let stillRejected = 0;
let skipped = 0;

for (const row of rows) {
  const ticker = (row.ticker || '').toUpperCase();
  const name = row.name || '';
  let classifierResult = {};
  try { classifierResult = JSON.parse(row.cr_text || '{}'); } catch {}

  const pegMechanism = (classifierResult.pegMechanism || '').toLowerCase();
  // Keep commodity-backed rejected
  if (pegMechanism.includes('commodity') || pegMechanism.includes('gold') || pegMechanism.includes('silver')) {
    console.log(`⏭️  SKIP (commodity): ${ticker} (${name})`);
    skipped++;
    continue;
  }

  const mcap = parseFloat(row.marketCap) || 0;
  if (mcap < 100000) {
    skipped++;
    continue;
  }

  const inferredCurrency = inferPegCurrencyFromTicker(ticker, name);
  const effectiveCurrency = inferredCurrency || row.pegCurrency;

  if (effectiveCurrency && ACCEPTED_PEG_CURRENCIES.has(effectiveCurrency)) {
    const newResult = {
      ...classifierResult,
      accept: true,
      reason: `Accepted via ticker inference: ${effectiveCurrency} stablecoin (DefiLlama not indexed)`,
      pegCurrency: effectiveCurrency,
      checkedAt: new Date().toISOString(),
    };

    await client.query(`
      UPDATE "publicStablecoins"
      SET "classifierResult" = $1::jsonb,
          "pegCurrency" = $2,
          "updatedAt" = NOW()
      WHERE id = $3
    `, [JSON.stringify(newResult), effectiveCurrency, row.id]);

    console.log(`✅ ACCEPTED: ${ticker} (${name}) → ${effectiveCurrency} | mcap: $${Math.round(mcap).toLocaleString()}`);
    accepted++;
  } else {
    console.log(`⏭️  STILL REJECTED: ${ticker} (${name}) — cannot infer currency`);
    stillRejected++;
  }
}

console.log(`\n=== RESULTS ===`);
console.log(`Accepted: ${accepted}`);
console.log(`Still rejected: ${stillRejected}`);
console.log(`Skipped: ${skipped}`);

await client.end();

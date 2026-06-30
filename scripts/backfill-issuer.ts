/**
 * backfill-issuer.ts
 *
 * Backfills `publicStablecoins.issuer` for rows where it's null. Two passes:
 *   1. Copy from `entityType` (which got the CSV's entity_type column on import)
 *   2. Read the v3 CSV and write any missing issuers by ticker match
 *
 * Idempotent — only writes when issuer is currently null. Run as:
 *
 *   DATABASE_URL=postgres://... npx tsx scripts/backfill-issuer.ts
 *
 * Or `--dry-run` to log what would change without writing.
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import postgres from 'postgres';

const DRY_RUN = process.argv.includes('--dry-run');
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const CSV_PATH = path.join(
  process.cwd(),
  'scripts/process-new-public-stablecoins/new-public-stablecoins-v3.csv'
);

function extractTicker(label: string | null | undefined): string | null {
  if (!label) return null;
  const m = String(label).match(/\(([A-Za-z0-9._-]+)\)\s*$/);
  return m?.[1] ?? null;
}

function clean(v: string | undefined | null): string | null {
  if (!v) return null;
  const t = v.trim();
  if (!t || t.toLowerCase() === 'none' || t.toLowerCase() === 'n/a') return null;
  return t;
}

async function main() {
  const sql = postgres(DATABASE_URL!);
  console.log(`=== backfill-issuer.ts ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  // ── Pass 1: copy entityType → issuer where issuer is null ────────────────
  const candidates = await sql<{ id: string; ticker: string; entityType: string }[]>`
    SELECT id, ticker, "entityType"
    FROM "publicStablecoins"
    WHERE issuer IS NULL AND "entityType" IS NOT NULL AND "entityType" <> ''
  `;
  console.log(`Pass 1: ${candidates.length} rows have entityType but no issuer.`);
  let pass1Updated = 0;
  for (const row of candidates) {
    if (DRY_RUN) {
      console.log(`  would set ${row.ticker} → "${row.entityType}"`);
    } else {
      await sql`UPDATE "publicStablecoins" SET issuer = ${row.entityType} WHERE id = ${row.id}`;
    }
    pass1Updated++;
  }
  console.log(`Pass 1: ${DRY_RUN ? 'would update' : 'updated'} ${pass1Updated} rows.\n`);

  // ── Pass 2: read CSV, update rows still missing issuer ───────────────────
  const stillMissing = await sql<{ id: string; ticker: string }[]>`
    SELECT id, ticker FROM "publicStablecoins" WHERE issuer IS NULL
  `;
  const byTicker = new Map<string, string>(); // ticker → issuer
  if (stillMissing.length > 0 && fs.existsSync(CSV_PATH)) {
    const records = parse(fs.readFileSync(CSV_PATH, 'utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as any[];
    for (const row of records) {
      const ticker = extractTicker(row['ndc'] || row['name'] || '');
      const issuer = clean(row['entity_type']);
      if (ticker && issuer) byTicker.set(ticker.toUpperCase(), issuer);
    }
    console.log(`Pass 2: CSV holds issuers for ${byTicker.size} tickers.`);
  } else if (!fs.existsSync(CSV_PATH)) {
    console.warn(`Pass 2: CSV not found at ${CSV_PATH} — skipping.`);
  }
  let pass2Updated = 0;
  for (const row of stillMissing) {
    const issuer = byTicker.get(row.ticker.toUpperCase());
    if (!issuer) continue;
    if (DRY_RUN) {
      console.log(`  would set ${row.ticker} → "${issuer}"`);
    } else {
      await sql`UPDATE "publicStablecoins" SET issuer = ${issuer} WHERE id = ${row.id}`;
    }
    pass2Updated++;
  }
  console.log(`Pass 2: ${DRY_RUN ? 'would update' : 'updated'} ${pass2Updated} rows.\n`);

  // ── Summary ──────────────────────────────────────────────────────────────
  const totals = await sql<{ filled: number; total: number }[]>`
    SELECT
      COUNT(*) FILTER (WHERE issuer IS NOT NULL)::int AS filled,
      COUNT(*)::int AS total
    FROM "publicStablecoins"
    WHERE live = 1
  `;
  const { filled, total } = totals[0];
  console.log(`Done. ${filled}/${total} live coins now have an issuer (${Math.round((filled / total) * 100)}%).`);
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { eq, ilike, or, sql } from 'drizzle-orm';

async function main() {
  const db = getDb()!;

  const jarvis = await db.select({
    ticker: publicStablecoins.ticker,
    name: publicStablecoins.name,
    live: publicStablecoins.live,
  })
    .from(publicStablecoins)
    .where(or(
      ilike(publicStablecoins.name, '%jarvis%'),
      ilike(publicStablecoins.ticker, 'j%'),
    ));

  console.log('Jarvis/j* tokens in DB:');
  jarvis.forEach(r => console.log(
    r.live === 1 ? '  LIVE   ' : '  RETIRED',
    r.ticker?.padEnd(10),
    r.name,
  ));

  const [total] = await db
    .select({ count: sql<number>`count(*)` })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));
  console.log('\nTotal live stablecoins:', total.count);
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

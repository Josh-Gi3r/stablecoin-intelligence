import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { eq, inArray, and, sql } from 'drizzle-orm';

async function main() {
  const db = getDb()!;

  const badTickers = ['PHPT', 'RMBCASH', 'USDCASH', 'THBK', 'POTENTIAL'];

  const rows = await db
    .select({ id: publicStablecoins.id, ticker: publicStablecoins.ticker, live: publicStablecoins.live })
    .from(publicStablecoins)
    .where(inArray(publicStablecoins.ticker, badTickers));

  const liveIds = rows.filter(r => r.live === 1).map(r => r.id);
  console.log(`Found ${liveIds.length} live rows for bad tickers:`, rows.map(r => `${r.ticker}(live=${r.live})`));

  if (liveIds.length > 0) {
    await db
      .update(publicStablecoins)
      .set({ live: 0, updatedAt: new Date() })
      .where(inArray(publicStablecoins.id, liveIds));
    console.log(`Retired ${liveIds.length} rows.`);
  } else {
    console.log('Nothing to retire.');
  }

  const [total] = await db
    .select({ count: sql<number>`count(*)` })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));
  console.log(`Total live now: ${total.count}`);

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { inArray } from 'drizzle-orm';

async function main() {
  const db = getDb()!;
  const badTickers = ['PHPT', 'RMBCASH', 'USDCASH'];
  const rows = await db
    .select({
      id: publicStablecoins.id,
      ticker: publicStablecoins.ticker,
      live: publicStablecoins.live,
      name: publicStablecoins.name,
    })
    .from(publicStablecoins)
    .where(inArray(publicStablecoins.ticker, badTickers));

  console.log(`Found ${rows.length} total rows for bad tickers:`);
  for (const r of rows) {
    console.log(`  id=${r.id} ticker=${r.ticker} live=${r.live} name=${r.name?.slice(0, 40)}`);
  }

  const liveIds = rows.filter(r => r.live === 1).map(r => r.id);
  if (liveIds.length > 0) {
    console.log(`\nRetiring ${liveIds.length} live rows...`);
    await db
      .update(publicStablecoins)
      .set({ live: 0, updatedAt: new Date() })
      .where(inArray(publicStablecoins.id, liveIds));
    console.log('Done.');
  } else {
    console.log('All already retired.');
  }

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

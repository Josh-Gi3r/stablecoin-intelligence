/**
 * Final check: list all live coins with mcap=0 AND vol=0, grouped by
 * whether they have a CoinGecko ID (data expected soon) or not.
 */
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import { eq, sql } from 'drizzle-orm';

async function main() {
  const db = getDb()!;

  const rows = await db
    .select({
      ticker: publicStablecoins.ticker,
      name: publicStablecoins.name,
      coingeckoId: publicStablecoins.coingeckoId,
      defillamaId: publicStablecoins.defillamaId,
      marketCap: publicStablecoins.marketCap,
      volume24h: publicStablecoins.volume24h,
      blockchains: publicStablecoins.blockchains,
      live: publicStablecoins.live,
    })
    .from(publicStablecoins)
    .where(eq(publicStablecoins.live, 1));

  const noData = rows.filter(r => {
    const mcap = parseFloat(String(r.marketCap ?? '0')) || 0;
    const vol = parseFloat(String(r.volume24h ?? '0')) || 0;
    return mcap === 0 && vol === 0;
  });

  const withCg = noData.filter(r => r.coingeckoId && r.coingeckoId.trim() !== '');
  const withDl = noData.filter(r => !r.coingeckoId && r.defillamaId && r.defillamaId.trim() !== '');
  const noSource = noData.filter(r => (!r.coingeckoId || !r.coingeckoId.trim()) && (!r.defillamaId || !r.defillamaId.trim()));

  console.log(`\nTotal live: ${rows.length}`);
  console.log(`Zero mcap + zero vol: ${noData.length}`);
  console.log(`  - Has CoinGecko ID (data expected): ${withCg.length}`);
  console.log(`  - Has DefiLlama ID only: ${withDl.length}`);
  console.log(`  - No upstream source at all: ${noSource.length}`);

  console.log(`\n--- No upstream source (truly orphaned) ---`);
  for (const r of noSource.sort((a, b) => (a.ticker ?? '').localeCompare(b.ticker ?? ''))) {
    let chains: string[] = [];
    try {
      if (typeof r.blockchains === 'string') chains = JSON.parse(r.blockchains);
      else if (Array.isArray(r.blockchains)) chains = r.blockchains as string[];
    } catch {}
    console.log(`  ${(r.ticker ?? '').padEnd(12)} ${r.name} | chains: ${chains.join(',') || 'none'}`);
  }

  console.log(`\n--- Has CoinGecko ID (awaiting price data) ---`);
  for (const r of withCg.sort((a, b) => (a.ticker ?? '').localeCompare(b.ticker ?? ''))) {
    console.log(`  ${(r.ticker ?? '').padEnd(12)} ${r.name} | cg: ${r.coingeckoId}`);
  }

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

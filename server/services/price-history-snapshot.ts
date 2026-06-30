/**
 * Daily price history snapshot — appends today's canonical price for every live
 * stablecoin to stablecoinPriceHistory. Idempotent (UNIQUE ticker+date constraint).
 * Called by the scheduler at 00:15 UTC and on-demand by the backfill script.
 */
import { getMergedCatalogue } from '../routers/stablecoins';
import { upsertDailyPrice } from './bloomberg-schema';

export async function snapshotTodayPrices(): Promise<{ rows: number }> {
  const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
  const coins = await getMergedCatalogue();
  let rows = 0;

  for (const coin of coins) {
    const price = coin.price != null ? String(coin.price) : null;
    const mcap  = coin.marketCap != null ? String(coin.marketCap) : null;
    const vol   = coin.volume24h != null ? String(coin.volume24h) : null;
    if (!price) continue;
    try {
      await upsertDailyPrice(coin.ticker, today, price, mcap, vol);
      rows++;
    } catch (err) {
      console.warn(`[PriceHistory] Failed to snapshot ${coin.ticker}:`, err);
    }
  }

  console.log(`[PriceHistory] Snapshot complete: ${rows} rows for ${today}`);
  return { rows };
}

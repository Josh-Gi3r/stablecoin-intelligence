/**
 * Price history orchestrator. Tries CoinGecko's market_chart first (broad
 * historical coverage, keyless), falls back to DefiLlama's coins/chart
 * endpoint as a redundancy layer.
 *
 * Every source normalises to the same shape: { prices: [[ms, price], ...] }.
 */

import { fetchCoinGeckoHistoricalData } from './coingecko';
import { cachedQuery } from '../cache';
import { getPriceHistoryFromDb } from './bloomberg-schema';

export interface PriceHistorySeries {
  prices: [number, number][];
  marketCaps: [number, number][];
  volumes: [number, number][];
}

const DEFILLAMA_CHART_BASE = 'https://coins.llama.fi/chart';

async function fetchDefillamaChart(
  coingeckoId: string,
  days: number,
): Promise<PriceHistorySeries> {
  const period = 86_400;
  const span = Math.max(days, 1);
  const start = Math.floor(Date.now() / 1000) - days * period;
  const coinKey = `coingecko:${coingeckoId}`;
  const url = `${DEFILLAMA_CHART_BASE}/${encodeURIComponent(coinKey)}?start=${start}&span=${span}&period=${period}&searchWidth=600`;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`DefiLlama chart ${res.status}`);
  }

  const json = (await res.json()) as {
    coins?: Record<string, { prices?: { timestamp: number; price: number }[] }>;
  };

  const points = json.coins?.[coinKey]?.prices ?? [];
  return {
    prices: points
      .filter((p) => Number.isFinite(p?.timestamp) && Number.isFinite(p?.price))
      .map((p) => [p.timestamp * 1000, p.price] as [number, number]),
    marketCaps: [],
    volumes: [],
  };
}

export async function fetchPriceHistory(
  ticker: string,
  days: number,
  coingeckoId: string | null,
): Promise<PriceHistorySeries> {
  const cacheKey = `priceHistory:${ticker.toUpperCase()}:${days}`;
  return cachedQuery(
    cacheKey,
    async () => {
      // 0. DB — for longer ranges (≥90 days), prefer DB snapshots which can
      //    hold up to 365 days. For shorter ranges the live CoinGecko data is
      //    more granular (hourly), so we only fall back to DB when CoinGecko fails.
      if (days >= 90) {
        try {
          const dbRows = await getPriceHistoryFromDb(ticker, days);
          if (dbRows.length >= 10) {
            return {
              prices: dbRows
                .filter(r => r.priceUsd && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
                .map(r => [new Date(r.date + 'T00:00:00Z').getTime(), parseFloat(r.priceUsd!)] as [number, number])
                .filter(([ts, v]) => isFinite(ts) && isFinite(v)),
              marketCaps: dbRows
                .filter(r => r.marketCapUsd && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
                .map(r => [new Date(r.date + 'T00:00:00Z').getTime(), parseFloat(r.marketCapUsd!)] as [number, number])
                .filter(([ts, v]) => isFinite(ts) && isFinite(v)),
              volumes: dbRows
                .filter(r => r.volume24hUsd && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
                .map(r => [new Date(r.date + 'T00:00:00Z').getTime(), parseFloat(r.volume24hUsd!)] as [number, number])
                .filter(([ts, v]) => isFinite(ts) && isFinite(v)),
            };
          }
        } catch (err) {
          console.warn(`[price-history] DB lookup failed for ${ticker}:`, (err as Error).message);
        }
      }

      // 1. CoinGecko (requires coingeckoId) — returns all three series.
      if (coingeckoId) {
        try {
          const cg = await fetchCoinGeckoHistoricalData(coingeckoId, days);
          if (cg.prices && cg.prices.length > 0) {
            return {
              prices: cg.prices,
              marketCaps: cg.market_caps ?? [],
              volumes: cg.total_volumes ?? [],
            };
          }
        } catch (err) {
          console.warn(`[price-history] CoinGecko failed for ${ticker}/${coingeckoId}:`, (err as Error).message);
        }
      }

      // 2. DefiLlama (also keyed by coingeckoId).
      if (coingeckoId) {
        try {
          const dl = await fetchDefillamaChart(coingeckoId, days);
          if (dl.prices.length > 0) {
            return dl;
          }
        } catch (err) {
          console.warn(`[price-history] DefiLlama failed for ${ticker}/${coingeckoId}:`, (err as Error).message);
        }
      }

      // 3. Final DB fallback (any range).
      try {
        const dbRows = await getPriceHistoryFromDb(ticker, days);
        if (dbRows.length > 0) {
          return {
            prices: dbRows
              .filter(r => r.priceUsd && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
              .map(r => [new Date(r.date + 'T00:00:00Z').getTime(), parseFloat(r.priceUsd!)] as [number, number])
              .filter(([ts, v]) => isFinite(ts) && isFinite(v)),
            marketCaps: [],
            volumes: [],
          };
        }
      } catch { /* ignore */ }

      return { prices: [], marketCaps: [], volumes: [] };
    },
    { ttl: 5 * 60 * 1000 },
  );
}

/**
 * Stablecoin Intelligence Public REST API — v1
 *
 * Clean JSON endpoints for wallets, DeFi protocols, AI agents, and developers.
 * Read-only, CORS-open, no auth required. Same canonical-merged data as the UI.
 *
 * Rate limit: shared with the public tRPC limiter (300 req/min per IP).
 *
 * Endpoints:
 *   GET /api/v1/stablecoins               — list with filters + pagination
 *   GET /api/v1/stablecoins/:ticker       — single coin + safety grade
 *   GET /api/v1/stablecoins/:ticker/safety — safety grade only
 *   GET /api/v1/stats                     — headline numbers
 *   GET /api/v1/currencies                — breakdown by peg currency
 *   GET /api/v1/chains                    — breakdown by chain
 */
import { Router, type Request, type Response } from 'express';
import { getMergedCatalogue, type StablecoinLiveData } from '../routers/stablecoins';
import { snapshotQuery } from '../services/snapshots';

export const v1Router = Router();

// CORS — open to all origins (public data API)
v1Router.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});
v1Router.options('*', (_req, res) => res.status(204).end());

function coin2json(c: StablecoinLiveData) {
  return {
    ticker: c.ticker,
    name: c.name,
    slug: c.slug,
    coingeckoId: c.coinGeckoId ?? null,
    price: c.price ?? null,
    marketCap: c.marketCap ?? null,
    volume24h: c.volume24h ?? null,
    priceChangePercentage24h: c.priceChangePercentage24h ?? null,
    circulatingSupply: c.circulatingSupply ?? null,
    backingType: c.backingType ?? null,
    pegCurrency: c.targetCurrency ?? 'USD',
    chains: c.blockchain ?? [],
    continent: c.continent ?? null,
    country: c.country ?? null,
    issuer: c.issuer ?? null,
    status: c.status,
    imageUrl: c.imageUrl ?? null,
    stablecoinintelUrl: `https://example.com/stablecoins/${c.slug || c.ticker.toLowerCase()}`,
  };
}

async function safetyFor(coin: StablecoinLiveData) {
  const upper = coin.ticker.toUpperCase();
  return snapshotQuery(`v1:safety:${upper}`, 30 * 60 * 1000, async () => {
    const { scoreLiveCoin } = await import('../services/safety');
    const { readReserves } = await import('../services/reserves');
    const { snapshot } = await readReserves(upper);
    return scoreLiveCoin(coin, snapshot);
  });
}

function safetyJson(s: Awaited<ReturnType<typeof safetyFor>>) {
  if (!s) return null;
  return {
    grade: s.grade,
    overall: s.overall,
    confidence: s.confidence,
    pillars: {
      reserves: s.reserves?.score ?? null,
      backing: s.backing?.score ?? null,
      stability: s.stability?.score ?? null,
      maturity: s.maturity?.score ?? null,
    },
    flags: s.flags ?? [],
    reservesAsOf: s.reservesAsOf ?? null,
  };
}

// ── GET /api/v1/stablecoins ──────────────────────────────────────────────────

v1Router.get('/stablecoins', async (req: Request, res: Response) => {
  const { currency, chain, status, search, sort = 'marketCap', order = 'desc' } = req.query;
  const page  = Math.max(1, parseInt(String(req.query.page  ?? '1'))  || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '50')) || 50));

  let coins = await getMergedCatalogue();

  if (currency) coins = coins.filter(c => (c.targetCurrency ?? 'USD').toUpperCase() === String(currency).toUpperCase());
  if (chain) {
    const q = String(chain).toLowerCase();
    coins = coins.filter(c => (c.blockchain ?? []).some(b => b.toLowerCase().includes(q)));
  }
  if (status) coins = coins.filter(c => c.status === String(status));
  if (search) {
    const q = String(search).toLowerCase();
    coins = coins.filter(c =>
      c.ticker.toLowerCase().includes(q) ||
      (c.name ?? '').toLowerCase().includes(q),
    );
  }

  const sortKey = String(sort) as keyof StablecoinLiveData;
  const asc = String(order) === 'asc';
  coins = [...coins].sort((a, b) => {
    const av = Number((a as any)[sortKey] ?? 0);
    const bv = Number((b as any)[sortKey] ?? 0);
    return asc ? av - bv : bv - av;
  });

  const total = coins.length;
  const data  = coins.slice((page - 1) * limit, page * limit).map(coin2json);

  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({ data, total, page, limit, updatedAt: new Date().toISOString() });
});

// ── GET /api/v1/stablecoins/:ticker ─────────────────────────────────────────

v1Router.get('/stablecoins/:ticker', async (req: Request, res: Response) => {
  const raw   = (req.params.ticker ?? '').trim();
  const upper = raw.toUpperCase();
  const coins = await getMergedCatalogue();
  const coin  = coins.find(c => c.ticker.toUpperCase() === upper || c.slug === raw.toLowerCase());

  if (!coin) {
    res.status(404).json({ error: 'Stablecoin not found', ticker: raw });
    return;
  }

  const safety = await safetyFor(coin);
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({ ...coin2json(coin), safety: safetyJson(safety) });
});

// ── GET /api/v1/stablecoins/:ticker/safety ───────────────────────────────────

v1Router.get('/stablecoins/:ticker/safety', async (req: Request, res: Response) => {
  const raw   = (req.params.ticker ?? '').trim();
  const upper = raw.toUpperCase();
  const coins = await getMergedCatalogue();
  const coin  = coins.find(c => c.ticker.toUpperCase() === upper || c.slug === raw.toLowerCase());

  if (!coin) {
    res.status(404).json({ error: 'Stablecoin not found', ticker: raw });
    return;
  }

  const safety = await safetyFor(coin);
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({
    ticker: coin.ticker,
    name:   coin.name,
    stablecoinintelUrl: `https://example.com/stablecoins/${coin.slug || coin.ticker.toLowerCase()}`,
    ...(safetyJson(safety) ?? { grade: 'UNRATED', overall: null, confidence: 'none', pillars: null, flags: [], reservesAsOf: null }),
  });
});

// ── GET /api/v1/stats ────────────────────────────────────────────────────────

v1Router.get('/stats', async (_req: Request, res: Response) => {
  const coins  = await getMergedCatalogue();
  const active = coins.filter(c => c.status !== 'deprecated');
  const totalMarketCap = active.reduce((s, c) => s + (c.marketCap ?? 0), 0);
  const totalVolume24h = active.reduce((s, c) => s + (c.volume24h ?? 0), 0);
  const fiat   = active.filter(c => c.backingType === 'Fiat').length;
  const crypto = active.filter(c => c.backingType === 'Crypto').length;

  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({
    totalCount: active.length,
    totalMarketCap,
    totalVolume24h,
    fiatBacked:    fiat,
    cryptoBacked:  crypto,
    otherBacked:   active.length - fiat - crypto,
    updatedAt: new Date().toISOString(),
  });
});

// ── GET /api/v1/currencies ───────────────────────────────────────────────────

v1Router.get('/currencies', async (_req: Request, res: Response) => {
  const coins  = await getMergedCatalogue();
  const active = coins.filter(c => c.status !== 'deprecated');
  const map    = new Map<string, { count: number; totalMarketCap: number; topTickers: string[] }>();

  for (const c of active) {
    const cur   = c.targetCurrency ?? 'USD';
    const entry = map.get(cur) ?? { count: 0, totalMarketCap: 0, topTickers: [] };
    entry.count++;
    entry.totalMarketCap += c.marketCap ?? 0;
    if (entry.topTickers.length < 5) entry.topTickers.push(c.ticker);
    map.set(cur, entry);
  }

  const currencies = [...map.entries()]
    .map(([code, d]) => ({ code, ...d }))
    .sort((a, b) => b.totalMarketCap - a.totalMarketCap);

  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.json({ currencies, updatedAt: new Date().toISOString() });
});

// ── GET /api/v1/chains ───────────────────────────────────────────────────────

v1Router.get('/chains', async (_req: Request, res: Response) => {
  const coins  = await getMergedCatalogue();
  const active = coins.filter(c => c.status !== 'deprecated');
  const map    = new Map<string, { count: number; totalMarketCap: number; topTickers: string[] }>();

  for (const c of active) {
    for (const chain of c.blockchain ?? []) {
      const entry = map.get(chain) ?? { count: 0, totalMarketCap: 0, topTickers: [] };
      entry.count++;
      entry.totalMarketCap += c.marketCap ?? 0;
      if (entry.topTickers.length < 5) entry.topTickers.push(c.ticker);
      map.set(chain, entry);
    }
  }

  const chains = [...map.entries()]
    .map(([name, d]) => ({ name, ...d }))
    .sort((a, b) => b.count - a.count);

  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.json({ chains, updatedAt: new Date().toISOString() });
});

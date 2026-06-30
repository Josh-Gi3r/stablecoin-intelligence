/**
 * Stablecoin Intelligence MCP Server — Model Context Protocol over HTTP (JSON-RPC 2.0)
 *
 * Exposes stablecoin intelligence as callable tools for Claude, Claude Code,
 * and any MCP-aware AI assistant.
 *
 * Mount: POST /api/mcp   (Claude Code: /mcp add https://example.com/api/mcp)
 *        GET  /api/mcp   (returns manifest — tool list for discoverability)
 *
 * Protocol: MCP 2024-11-05, Streamable HTTP transport (regular JSON responses).
 *
 * Tools:
 *   list_stablecoins   — directory with filters
 *   get_stablecoin     — full coin detail + safety grade
 *   get_safety_grade   — grade + pillars only
 *   compare_stablecoins — side-by-side for up to 5 coins
 *   get_market_stats   — headline numbers
 */
import { Router, type Request, type Response } from 'express';
import { getMergedCatalogue } from '../routers/stablecoins';
import { snapshotQuery } from '../services/snapshots';

export const mcpRouter = Router();

// ── Tool definitions ─────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'list_stablecoins',
    description:
      'List stablecoins tracked by Stablecoin Intelligence. Filter by peg currency, chain, status, or a text search. ' +
      'Returns market data, safety grade, backing type, and a direct Stablecoin Intelligence link per coin.',
    inputSchema: {
      type: 'object',
      properties: {
        currency: { type: 'string', description: 'Peg currency code (USD, EUR, GBP, JPY, etc.)' },
        chain:    { type: 'string', description: 'Blockchain name (ethereum, solana, base, arbitrum, etc.)' },
        status:   { type: 'string', enum: ['active', 'low-volume', 'dormant', 'rwa-otc', 'new-launch', 'low-cap'], description: 'Activity status' },
        search:   { type: 'string', description: 'Search by ticker or name' },
        limit:    { type: 'number', description: 'Max results (1–100, default 20)', default: 20 },
      },
    },
  },
  {
    name: 'get_stablecoin',
    description:
      'Get full details for a single stablecoin: market data, safety grade (A–D), pillar scores, ' +
      'backing type, peg currency, chain deployments, issuer, and regulatory status.',
    inputSchema: {
      type: 'object',
      required: ['ticker'],
      properties: {
        ticker: { type: 'string', description: 'Ticker symbol (e.g. USDC, USDT, DAI, EURC)' },
      },
    },
  },
  {
    name: 'get_safety_grade',
    description:
      'Get the Stablecoin Intelligence safety grade and pillar breakdown for a stablecoin. ' +
      'Grade A = strong, B = sound, C = watch, D = high-risk, UNRATED = no public market. ' +
      'Four pillars: reserves quality, backing mechanism, peg stability, and maturity.',
    inputSchema: {
      type: 'object',
      required: ['ticker'],
      properties: {
        ticker: { type: 'string', description: 'Ticker symbol' },
      },
    },
  },
  {
    name: 'compare_stablecoins',
    description:
      'Compare 2–5 stablecoins side by side: market cap, safety grade, backing type, ' +
      'peg currency, chain count, and key risk flags.',
    inputSchema: {
      type: 'object',
      required: ['tickers'],
      properties: {
        tickers: {
          type: 'array',
          items: { type: 'string' },
          minItems: 2,
          maxItems: 5,
          description: 'List of ticker symbols to compare',
        },
      },
    },
  },
  {
    name: 'get_market_stats',
    description:
      'Stablecoin Intelligence overview: total stablecoin count, total market cap, 24h volume, and breakdown by backing type.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

const SERVER_INFO = { name: 'stablecoinintel', version: '1.0.0' };
const PROTOCOL_VERSION = '2024-11-05';

// ── Helpers ──────────────────────────────────────────────────────────────────

function jsonrpcOk(id: unknown, result: unknown) {
  return { jsonrpc: '2.0', id, result };
}
function jsonrpcErr(id: unknown, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}
function textContent(text: string) {
  return { content: [{ type: 'text', text }] };
}
function json2text(data: unknown) {
  return textContent(JSON.stringify(data, null, 2));
}

async function getSafety(ticker: string, coin: Awaited<ReturnType<typeof getMergedCatalogue>>[number]) {
  const upper = ticker.toUpperCase();
  return snapshotQuery(`mcp:safety:${upper}`, 30 * 60 * 1000, async () => {
    const { scoreLiveCoin } = await import('../services/safety');
    const { readReserves }  = await import('../services/reserves');
    const { snapshot } = await readReserves(upper);
    return scoreLiveCoin(coin, snapshot);
  });
}

// ── Tool implementations ─────────────────────────────────────────────────────

async function callListStablecoins(args: Record<string, unknown>) {
  const { currency, chain, status, search } = args;
  const limit = Math.min(100, Math.max(1, Number(args.limit ?? 20)));

  let coins = await getMergedCatalogue();
  if (currency) coins = coins.filter(c => (c.targetCurrency ?? 'USD').toUpperCase() === String(currency).toUpperCase());
  if (chain)    coins = coins.filter(c => (c.blockchain ?? []).some(b => b.toLowerCase().includes(String(chain).toLowerCase())));
  if (status)   coins = coins.filter(c => c.status === String(status));
  if (search) {
    const q = String(search).toLowerCase();
    coins    = coins.filter(c => c.ticker.toLowerCase().includes(q) || (c.name ?? '').toLowerCase().includes(q));
  }

  const data = coins.slice(0, limit).map(c => ({
    ticker:      c.ticker,
    name:        c.name,
    marketCap:   c.marketCap ?? null,
    volume24h:   c.volume24h ?? null,
    pegCurrency: c.targetCurrency ?? 'USD',
    backingType: c.backingType ?? null,
    chains:      c.blockchain ?? [],
    status:      c.status,
    stablecoinintelUrl:    `https://example.com/stablecoins/${c.slug || c.ticker.toLowerCase()}`,
  }));

  return json2text({ total: coins.length, shown: data.length, stablecoins: data });
}

async function callGetStablecoin(args: Record<string, unknown>) {
  const raw   = String(args.ticker ?? '').trim();
  const upper = raw.toUpperCase();
  const coins = await getMergedCatalogue();
  const coin  = coins.find(c => c.ticker.toUpperCase() === upper || c.slug === raw.toLowerCase());
  if (!coin) return textContent(`No stablecoin found for ticker "${raw}" in the Stablecoin Intelligence catalogue.`);

  const s = await getSafety(coin.ticker, coin);
  return json2text({
    ticker:      coin.ticker,
    name:        coin.name,
    price:       coin.price ?? null,
    marketCap:   coin.marketCap ?? null,
    volume24h:   coin.volume24h ?? null,
    pegCurrency: coin.targetCurrency ?? 'USD',
    backingType: coin.backingType ?? null,
    chains:      coin.blockchain ?? [],
    issuer:      coin.issuer ?? null,
    continent:   coin.continent ?? null,
    status:      coin.status,
    safety: s ? {
      grade:      s.grade,
      overall:    s.overall,
      confidence: s.confidence,
      pillars: {
        reserves:  s.reserves?.score ?? null,
        backing:   s.backing?.score  ?? null,
        stability: s.stability?.score ?? null,
        maturity:  s.maturity?.score  ?? null,
      },
      flags:       s.flags ?? [],
      reservesAsOf: s.reservesAsOf ?? null,
    } : { grade: 'UNRATED' },
    stablecoinintelUrl: `https://example.com/stablecoins/${coin.slug || coin.ticker.toLowerCase()}`,
  });
}

async function callGetSafetyGrade(args: Record<string, unknown>) {
  const raw   = String(args.ticker ?? '').trim();
  const upper = raw.toUpperCase();
  const coins = await getMergedCatalogue();
  const coin  = coins.find(c => c.ticker.toUpperCase() === upper || c.slug === raw.toLowerCase());
  if (!coin) return textContent(`No stablecoin found for ticker "${raw}" in the Stablecoin Intelligence catalogue.`);

  const s = await getSafety(coin.ticker, coin);
  if (!s) return textContent(`${coin.ticker} (${coin.name}): UNRATED — no public market data available.`);

  return json2text({
    ticker:      coin.ticker,
    name:        coin.name,
    grade:       s.grade,
    overall:     s.overall,
    confidence:  s.confidence,
    pillars: {
      reserves:  { score: s.reserves?.score ?? null,  note: s.reserves?.note  ?? null },
      backing:   { score: s.backing?.score  ?? null,  note: s.backing?.note   ?? null },
      stability: { score: s.stability?.score ?? null, note: s.stability?.note ?? null },
      maturity:  { score: s.maturity?.score  ?? null, note: s.maturity?.note  ?? null },
    },
    flags:       s.flags ?? [],
    reservesAsOf: s.reservesAsOf ?? null,
    stablecoinintelUrl:    `https://example.com/stablecoins/${coin.slug || coin.ticker.toLowerCase()}`,
  });
}

async function callCompareStablecoins(args: Record<string, unknown>) {
  const tickers = (Array.isArray(args.tickers) ? args.tickers : []).map(String).slice(0, 5);
  if (tickers.length < 2) return textContent('Provide 2–5 tickers to compare.');

  const coins = await getMergedCatalogue();
  const results = await Promise.all(tickers.map(async (t) => {
    const upper = t.toUpperCase();
    const coin  = coins.find(c => c.ticker.toUpperCase() === upper || c.slug === t.toLowerCase());
    if (!coin) return { ticker: upper, error: 'not found' };

    const s = await getSafety(coin.ticker, coin);
    return {
      ticker:      coin.ticker,
      name:        coin.name,
      marketCap:   coin.marketCap ?? null,
      safetyGrade: s?.grade ?? 'UNRATED',
      overall:     s?.overall ?? null,
      flags:       s?.flags ?? [],
      backingType: coin.backingType ?? null,
      pegCurrency: coin.targetCurrency ?? 'USD',
      chainCount:  (coin.blockchain ?? []).length,
      status:      coin.status,
      stablecoinintelUrl:    `https://example.com/stablecoins/${coin.slug || coin.ticker.toLowerCase()}`,
    };
  }));

  return json2text({ comparison: results });
}

async function callGetMarketStats() {
  const coins  = await getMergedCatalogue();
  const active = coins.filter(c => c.status !== 'deprecated');
  return json2text({
    totalCount:    active.length,
    totalMarketCap: active.reduce((s, c) => s + (c.marketCap ?? 0), 0),
    totalVolume24h: active.reduce((s, c) => s + (c.volume24h  ?? 0), 0),
    fiatBacked:    active.filter(c => c.backingType === 'Fiat').length,
    cryptoBacked:  active.filter(c => c.backingType === 'Crypto').length,
    otherBacked:   active.filter(c => !['Fiat','Crypto'].includes(c.backingType ?? '')).length,
    stablecoinintelUrl:      'https://example.com',
  });
}

// ── Route handlers ───────────────────────────────────────────────────────────

// GET  /api/mcp — manifest (tool list for discoverability)
mcpRouter.get('/', (_req: Request, res: Response) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json({
    server:  SERVER_INFO,
    protocol: PROTOCOL_VERSION,
    description: 'Stablecoin Intelligence stablecoin intelligence — MCP tools for AI assistants',
    tools: TOOLS,
    endpoint: 'https://example.com/api/mcp',
    usage: 'POST /api/mcp with JSON-RPC 2.0 body. No auth required.',
  });
});

// POST /api/mcp — MCP JSON-RPC 2.0
mcpRouter.post('/', async (req: Request, res: Response) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');

  const { jsonrpc, id, method, params } = req.body ?? {};

  if (jsonrpc !== '2.0') {
    res.status(400).json(jsonrpcErr(id ?? null, -32600, 'Invalid JSON-RPC version'));
    return;
  }

  try {
    switch (method) {
      case 'initialize':
        res.json(jsonrpcOk(id, {
          protocolVersion: PROTOCOL_VERSION,
          serverInfo: SERVER_INFO,
          capabilities: { tools: {} },
        }));
        break;

      case 'notifications/initialized':
        res.status(204).end();
        break;

      case 'tools/list':
        res.json(jsonrpcOk(id, { tools: TOOLS }));
        break;

      case 'tools/call': {
        const name = String(params?.name ?? '');
        const args = (params?.arguments ?? {}) as Record<string, unknown>;

        let result;
        switch (name) {
          case 'list_stablecoins':    result = await callListStablecoins(args);    break;
          case 'get_stablecoin':      result = await callGetStablecoin(args);      break;
          case 'get_safety_grade':    result = await callGetSafetyGrade(args);     break;
          case 'compare_stablecoins': result = await callCompareStablecoins(args); break;
          case 'get_market_stats':    result = await callGetMarketStats();         break;
          default:
            res.json(jsonrpcErr(id, -32601, `Unknown tool: ${name}`));
            return;
        }
        res.json(jsonrpcOk(id, result));
        break;
      }

      default:
        res.json(jsonrpcErr(id, -32601, `Method not found: ${method}`));
    }
  } catch (err) {
    console.error('[mcp]', err);
    res.json(jsonrpcErr(id, -32603, 'Internal error'));
  }
});

mcpRouter.options('/', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.status(204).end();
});

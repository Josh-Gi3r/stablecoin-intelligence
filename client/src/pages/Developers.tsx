import { useState } from 'react';
import { Link } from 'wouter';
import { Code2, Globe, Zap, Copy, Check, ExternalLink, Server } from 'lucide-react';
import Header from '@/components/Header';
import { updateSEO } from '@/lib/seo';

const BASE = 'https://example.com';

// ── Code snippet copy button ─────────────────────────────────────────────────
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="flex items-center gap-1 text-[10px] font-mono text-gray-400 hover:text-white transition"
    >
      {copied ? <Check size={12} className="text-[#00D26A]" /> : <Copy size={12} />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

// ── Single code block ─────────────────────────────────────────────────────────
function CodeBlock({ code, lang = 'bash' }: { code: string; lang?: string }) {
  return (
    <div className="relative bg-gray-950 border-2 border-black rounded-none overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-800">
        <span className="font-mono text-[10px] text-gray-500 uppercase">{lang}</span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-4 text-sm text-gray-100 font-mono leading-relaxed whitespace-pre">{code}</pre>
    </div>
  );
}

// ── Endpoint row ──────────────────────────────────────────────────────────────
function Endpoint({ method = 'GET', path, description, params, example }: {
  method?: string;
  path: string;
  description: string;
  params?: { name: string; type: string; required?: boolean; description: string }[];
  example?: string;
}) {
  const [open, setOpen] = useState(false);
  const METHOD_COLOR = method === 'GET' ? 'bg-[#00D26A] text-black' : 'bg-amber-400 text-black';

  return (
    <div className="border-2 border-black overflow-hidden shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 p-3 bg-white hover:bg-gray-50 text-left transition"
      >
        <span className={`font-mono text-[11px] font-bold px-2 py-0.5 min-w-[40px] text-center ${METHOD_COLOR}`}>
          {method}
        </span>
        <code className="font-mono text-sm text-gray-900 flex-1">{path}</code>
        <span className="text-xs text-gray-500 hidden sm:block">{description}</span>
      </button>

      {open && (
        <div className="border-t-2 border-black bg-gray-50 p-4 space-y-4">
          <p className="text-sm text-gray-700">{description}</p>

          {params && params.length > 0 && (
            <div>
              <p className="font-mono text-xs font-bold uppercase text-gray-500 mb-2">Parameters</p>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-black">
                    <th className="text-left py-1 pr-4 font-mono font-bold">Name</th>
                    <th className="text-left py-1 pr-4 font-mono font-bold">Type</th>
                    <th className="text-left py-1 pr-4 font-mono font-bold">Required</th>
                    <th className="text-left py-1 font-mono font-bold">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {params.map(p => (
                    <tr key={p.name} className="border-b border-gray-200">
                      <td className="py-1.5 pr-4 font-mono text-gray-900">{p.name}</td>
                      <td className="py-1.5 pr-4 text-blue-700">{p.type}</td>
                      <td className="py-1.5 pr-4">{p.required ? <span className="text-red-600 font-bold">Yes</span> : <span className="text-gray-400">No</span>}</td>
                      <td className="py-1.5 text-gray-600">{p.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {example && (
            <div>
              <p className="font-mono text-xs font-bold uppercase text-gray-500 mb-2">Example</p>
              <CodeBlock code={example} lang="http" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Section header ─────────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-12">
      <h2 className="font-mono text-xl font-bold uppercase mb-4 flex items-center gap-2 border-b-2 border-black pb-2">
        {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function Developers() {
  updateSEO({
    title: 'Developer API — Stablecoin Intelligence',
    description: 'Open stablecoin data API. No auth required for public endpoints. JSON, fast, cached.',
    url: `${BASE}/developers`,
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      {/* Hero */}
      <div className="bg-black text-white py-16 px-4 border-b-4 border-[#00D26A]">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <Code2 size={28} className="text-[#00D26A]" />
            <span className="font-mono text-[#00D26A] font-bold uppercase tracking-wider text-sm">Developers</span>
          </div>
          <h1 className="font-mono text-4xl sm:text-5xl font-black mb-4 uppercase">
            Stablecoin Intelligence<br />Data API
          </h1>
          <p className="text-gray-300 text-lg max-w-xl mb-6">
            Open stablecoin market data. No API key required for public endpoints.
            CORS-enabled. Cached at the edge.
          </p>
          <div className="flex flex-wrap gap-3">
            <span className="bg-[#00D26A] text-black font-mono text-xs font-bold px-3 py-1.5 border-2 border-[#00D26A]">
              ⚡ No auth required
            </span>
            <span className="border-2 border-gray-600 text-gray-300 font-mono text-xs font-bold px-3 py-1.5">
              CORS enabled
            </span>
            <span className="border-2 border-gray-600 text-gray-300 font-mono text-xs font-bold px-3 py-1.5">
              JSON / REST
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12">

        {/* Quick start */}
        <Section title="Quick Start">
          <p className="text-sm text-gray-600 mb-4">
            All endpoints are available at <code className="bg-gray-100 px-1 font-mono text-sm">{BASE}/api/trpc/</code>.
            Use GET for read queries.
          </p>
          <CodeBlock
            lang="bash"
            code={`# Get all stablecoins (merged, deduplicated)
curl '${BASE}/api/trpc/stablecoins.getAll?batch=1&input={}'

# Get a single coin by ticker
curl '${BASE}/api/trpc/stablecoins.getByTicker?batch=1&input={"0":{"json":{"ticker":"USDT"}}}'

# Get price history (7, 30, 90, 365 days)
curl '${BASE}/api/trpc/stablecoins.getPriceHistory?batch=1&input={"0":{"json":{"ticker":"USDT","days":"30"}}}'`}
          />
        </Section>

        {/* REST endpoints */}
        <Section title="Stablecoins API">
          <Endpoint
            path="/api/trpc/stablecoins.getAll"
            description="Returns all stablecoins, deduplicated by canonical ticker. Includes price, market cap, volume, peg deviation."
            example={`GET ${BASE}/api/trpc/stablecoins.getAll?batch=1&input={}`}
          />
          <Endpoint
            path="/api/trpc/stablecoins.getByTicker"
            description="Full detail for one stablecoin: all chain deployments, reserves, safety score, issuer info."
            params={[{ name: 'ticker', type: 'string', required: true, description: 'e.g. USDT, USDC, DAI' }]}
            example={`GET ${BASE}/api/trpc/stablecoins.getByTicker?batch=1&input={"0":{"json":{"ticker":"USDC"}}}`}
          />
          <Endpoint
            path="/api/trpc/stablecoins.getPriceHistory"
            description="OHLCV-style daily price, market cap, and volume arrays for the requested window."
            params={[
              { name: 'ticker', type: 'string', required: true, description: 'e.g. USDT' },
              { name: 'days', type: "'7' | '30' | '90' | '365'", required: true, description: 'Look-back window' },
            ]}
            example={`GET ${BASE}/api/trpc/stablecoins.getPriceHistory?batch=1&input={"0":{"json":{"ticker":"USDT","days":"90"}}}`}
          />
          <Endpoint
            path="/api/trpc/stablecoins.getOverviewStats"
            description="Aggregate market stats: total stablecoin market cap, 24h volume, top issuer breakdown."
            example={`GET ${BASE}/api/trpc/stablecoins.getOverviewStats?batch=1&input={}`}
          />
          <Endpoint
            path="/api/trpc/stablecoins.marketData"
            description="Sorted market data table: price, change, peg deviation, dominance."
            example={`GET ${BASE}/api/trpc/stablecoins.marketData?batch=1&input={}`}
          />
        </Section>

        {/* Events */}
        <Section title="Events API">
          <Endpoint
            path="/api/trpc/coinEvents.getByTicker"
            description="Regulatory and milestone timeline for a stablecoin. Returns events sorted newest-first."
            params={[{ name: 'ticker', type: 'string', required: true, description: 'e.g. USDT' }]}
            example={`GET ${BASE}/api/trpc/coinEvents.getByTicker?batch=1&input={"0":{"json":{"ticker":"USDT"}}}`}
          />
        </Section>

        {/* Issuance Flow */}
        <Section title="Issuance Flow API">
          <Endpoint
            path="/api/trpc/issuanceFlow.getAll"
            description="Recent mint/redeem movements across major stablecoins. Updates every 15 minutes."
            example={`GET ${BASE}/api/trpc/issuanceFlow.getAll?batch=1&input={}`}
          />
          <Endpoint
            path="/api/trpc/movers.getAll"
            description="7-day biggest market-cap movers + new launches."
            example={`GET ${BASE}/api/trpc/movers.getAll?batch=1&input={}`}
          />
        </Section>

        {/* Response format */}
        <Section title="Response Format">
          <p className="text-sm text-gray-600 mb-4">
            All tRPC responses are wrapped in a batch envelope. The payload you care about is at <code className="font-mono bg-gray-100 px-1">result[0].data.json</code>.
          </p>
          <CodeBlock
            lang="json"
            code={`// Example: stablecoins.getOverviewStats response shape
[
  {
    "result": {
      "data": {
        "json": {
          "totalMarketCap": 180000000000,
          "totalVolume24h": 42000000000,
          "coinCount": 142,
          "topIssuers": [
            { "name": "Tether", "ticker": "USDT", "marketCapShare": 0.62 }
          ]
        }
      }
    }
  }
]`}
          />
        </Section>

        {/* MCP Server */}
        <Section title="MCP Server (AI Agents)">
          <div className="border-2 border-black bg-white p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="flex items-center gap-3 mb-3">
              <Server size={20} />
              <h3 className="font-mono font-bold text-lg uppercase">stablecoinintel-mcp</h3>
              <span className="text-[10px] bg-amber-100 text-amber-700 border border-amber-300 px-2 py-0.5 font-mono font-bold uppercase">
                Coming soon
              </span>
            </div>
            <p className="text-sm text-gray-700 mb-4">
              A Model Context Protocol server that exposes Stablecoin Intelligence stablecoin data as tools
              for Claude, GPT, and other MCP-compatible AI assistants. Query stablecoin
              prices, reserves, peg history, and regulatory events directly from your AI
              workflow.
            </p>
            <div className="space-y-3">
              <p className="font-mono text-xs font-bold uppercase text-gray-500">Planned tools</p>
              {[
                ['get_stablecoin', 'Fetch full details for any stablecoin by ticker'],
                ['list_stablecoins', 'List all stablecoins with market data'],
                ['get_peg_history', 'Get peg deviation history for risk analysis'],
                ['get_coin_events', 'Get regulatory timeline for a stablecoin'],
                ['get_market_overview', 'Get aggregate market stats'],
              ].map(([name, desc]) => (
                <div key={name} className="flex items-start gap-3 text-sm">
                  <code className="font-mono text-[#00D26A] font-bold whitespace-nowrap">{name}</code>
                  <span className="text-gray-600">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* Rate limits */}
        <Section title="Rate Limits &amp; Caching">
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              { label: 'Public endpoints', value: 'Unlimited', sub: 'No auth required' },
              { label: 'Edge cache TTL', value: '60s', sub: 'stale-while-revalidate 5 min' },
              { label: 'Price history TTL', value: '5 min', sub: 'CoinGecko + DefiLlama' },
            ].map(({ label, value, sub }) => (
              <div key={label} className="border-2 border-black bg-white p-4 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                <p className="font-mono text-xs uppercase text-gray-500 mb-1">{label}</p>
                <p className="font-mono text-2xl font-black">{value}</p>
                <p className="text-xs text-gray-500 mt-1">{sub}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Footer */}
        <div className="border-t-2 border-black pt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-sm font-bold uppercase">Stablecoin Intelligence Stablecoin Intelligence</p>
            <p className="text-sm text-gray-500">Open data for the stablecoin economy</p>
          </div>
          <div className="flex gap-4">
            <Link href="/stablecoins" className="text-sm text-[#00D26A] hover:underline flex items-center gap-1">
              <Globe size={13} />
              Directory
            </Link>
            <Link href="/market" className="text-sm text-[#00D26A] hover:underline flex items-center gap-1">
              <Zap size={13} />
              Market
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

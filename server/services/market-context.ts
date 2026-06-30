/**
 * Market-context service — pulls macro indicators that the homepage and
 * indices need but aren't per-coin data:
 *
 *   Crypto Fear & Greed Index      — alternative.me public feed (free, no key)
 *   BTC dominance + total crypto   — CoinGecko /global (free, no key needed)
 *     market cap
 *   Total DeFi TVL                 — DefiLlama /v2/historicalChainTvl
 *   Ethereum gas (gwei)            — Etherscan free gas oracle
 *
 * Every fetcher caches in-memory and degrades gracefully (returns last good
 * value or a neutral default when the upstream is down).
 */

const ALT_FNG_URL = "https://api.alternative.me/fng/?limit=30";
const CG_GLOBAL_URL = "https://api.coingecko.com/api/v3/global";
const DEFI_TVL_URL = "https://api.llama.fi/v2/historicalChainTvl";
const ETH_GAS_URL = "https://api.etherscan.io/api?module=gastracker&action=gasoracle";

const FNG_TTL_MS = 60 * 60 * 1000;       // 1 h  (alternative.me publishes daily)
const GLOBAL_TTL_MS = 15 * 60 * 1000;    // 15 m
const DEFI_TVL_TTL_MS = 60 * 60 * 1000;  // 1 h  (slow-moving)
const ETH_GAS_TTL_MS = 90 * 1000;        // 90 s

// ─── Crypto Fear & Greed (alternative.me) ────────────────────────────────────

export type CryptoFearGreed = {
  value: number;                  // 0-100
  classification: string;         // "Extreme Fear" | "Fear" | "Neutral" | "Greed" | "Extreme Greed"
  timestamp: string;              // ISO-8601 from upstream
  history: { value: number; date: string }[]; // last 30 days
};

let _fngCache: { data: CryptoFearGreed; fetchedAt: number } | null = null;

export async function getCryptoFearGreed(): Promise<CryptoFearGreed | null> {
  const now = Date.now();
  if (_fngCache && now - _fngCache.fetchedAt < FNG_TTL_MS) {
    return _fngCache.data;
  }
  try {
    const res = await fetch(ALT_FNG_URL, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) {
      console.warn(`[market-context] alternative.me F&G returned ${res.status}`);
      return _fngCache?.data ?? null;
    }
    const json: any = await res.json();
    const rows: any[] = Array.isArray(json?.data) ? json.data : [];
    if (rows.length === 0) return _fngCache?.data ?? null;

    const latest = rows[0];
    const value = Number(latest.value);
    const history = rows
      .map((r) => ({
        value: Number(r.value),
        date: new Date(Number(r.timestamp) * 1000).toISOString(),
      }))
      .filter((r) => Number.isFinite(r.value));

    const data: CryptoFearGreed = {
      value,
      classification: String(latest.value_classification ?? "Neutral"),
      timestamp: new Date(Number(latest.timestamp) * 1000).toISOString(),
      history: history.reverse(), // chronological
    };
    _fngCache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[market-context] crypto F&G fetch failed:", err);
    return _fngCache?.data ?? null;
  }
}

// ─── Global market context (CoinGecko /global) ───────────────────────────────

export type GlobalMarket = {
  totalCryptoMcapUsd: number;
  totalCryptoVolume24hUsd: number;
  btcDominancePct: number;
  ethDominancePct: number;
  stablecoinSharePct: number | null; // null if total stablecoin mcap unavailable
  activeCryptocurrencies: number;
  markets: number;
  updatedAt: string;
};

let _globalCache: { data: GlobalMarket; fetchedAt: number } | null = null;

export async function getGlobalMarket(opts?: {
  totalStablecoinMcapUsd?: number;
}): Promise<GlobalMarket | null> {
  const now = Date.now();
  if (_globalCache && now - _globalCache.fetchedAt < GLOBAL_TTL_MS) {
    if (opts?.totalStablecoinMcapUsd && _globalCache.data.totalCryptoMcapUsd > 0) {
      return {
        ..._globalCache.data,
        stablecoinSharePct:
          (opts.totalStablecoinMcapUsd / _globalCache.data.totalCryptoMcapUsd) * 100,
      };
    }
    return _globalCache.data;
  }

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const cgKey = process.env.COINGECKO_API_KEY;
    if (cgKey) headers["x-cg-demo-api-key"] = cgKey;

    const res = await fetch(CG_GLOBAL_URL, {
      signal: AbortSignal.timeout(6000),
      headers,
    });
    if (!res.ok) {
      console.warn(`[market-context] CG /global returned ${res.status}`);
      return _globalCache?.data ?? null;
    }
    const json: any = await res.json();
    const d = json?.data;
    if (!d) return _globalCache?.data ?? null;

    const totalCryptoMcapUsd = Number(d.total_market_cap?.usd ?? 0);
    const data: GlobalMarket = {
      totalCryptoMcapUsd,
      totalCryptoVolume24hUsd: Number(d.total_volume?.usd ?? 0),
      btcDominancePct: Number(d.market_cap_percentage?.btc ?? 0),
      ethDominancePct: Number(d.market_cap_percentage?.eth ?? 0),
      stablecoinSharePct:
        opts?.totalStablecoinMcapUsd && totalCryptoMcapUsd > 0
          ? (opts.totalStablecoinMcapUsd / totalCryptoMcapUsd) * 100
          : null,
      activeCryptocurrencies: Number(d.active_cryptocurrencies ?? 0),
      markets: Number(d.markets ?? 0),
      updatedAt: new Date().toISOString(),
    };
    _globalCache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[market-context] CG /global fetch failed:", err);
    return _globalCache?.data ?? null;
  }
}

// ─── Total DeFi TVL (DefiLlama) ───────────────────────────────────────────────

export type DefiTvl = {
  latestTvlUsd: number;
  prev7dTvlUsd: number;
  change7dPct: number;
  updatedAt: string;
};

let _defiTvlCache: { data: DefiTvl; fetchedAt: number } | null = null;

export async function getDefiTvl(): Promise<DefiTvl | null> {
  const now = Date.now();
  if (_defiTvlCache && now - _defiTvlCache.fetchedAt < DEFI_TVL_TTL_MS) {
    return _defiTvlCache.data;
  }
  try {
    const res = await fetch(DEFI_TVL_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      console.warn(`[market-context] DefiLlama TVL returned ${res.status}`);
      return _defiTvlCache?.data ?? null;
    }
    const arr: any[] = await res.json();
    if (!Array.isArray(arr) || arr.length < 8) return _defiTvlCache?.data ?? null;

    const latest = arr[arr.length - 1];
    const prev7d = arr[arr.length - 8];
    const latestTvlUsd = Number(latest?.tvl ?? 0);
    const prev7dTvlUsd = Number(prev7d?.tvl ?? 0);
    const change7dPct =
      prev7dTvlUsd > 0 ? ((latestTvlUsd - prev7dTvlUsd) / prev7dTvlUsd) * 100 : 0;

    const data: DefiTvl = {
      latestTvlUsd,
      prev7dTvlUsd,
      change7dPct,
      updatedAt: new Date().toISOString(),
    };
    _defiTvlCache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[market-context] DeFi TVL fetch failed:", err);
    return _defiTvlCache?.data ?? null;
  }
}

// ─── Ethereum gas (Etherscan free tier) ──────────────────────────────────────

export type EthGas = {
  safeGwei: number;
  proposeGwei: number;
  fastGwei: number;
  suggestBaseFeeGwei: number | null;
  updatedAt: string;
};

let _gasCache: { data: EthGas; fetchedAt: number } | null = null;

export async function getEthGas(): Promise<EthGas | null> {
  const now = Date.now();
  if (_gasCache && now - _gasCache.fetchedAt < ETH_GAS_TTL_MS) {
    return _gasCache.data;
  }
  try {
    // Etherscan free tier permits gas-oracle calls without an API key. If a
    // key is set we attach it to lift the rate limit.
    const apiKey = process.env.ETHERSCAN_API_KEY;
    const url = apiKey ? `${ETH_GAS_URL}&apikey=${apiKey}` : ETH_GAS_URL;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) {
      console.warn(`[market-context] Etherscan gas returned ${res.status}`);
      return _gasCache?.data ?? null;
    }
    const json: any = await res.json();
    if (json?.status !== "1" || !json?.result) {
      console.warn("[market-context] Etherscan gas non-OK:", json?.message);
      return _gasCache?.data ?? null;
    }
    const r = json.result;
    const data: EthGas = {
      safeGwei: Number(r.SafeGasPrice ?? 0),
      proposeGwei: Number(r.ProposeGasPrice ?? 0),
      fastGwei: Number(r.FastGasPrice ?? 0),
      suggestBaseFeeGwei:
        r.suggestBaseFee != null ? Number(r.suggestBaseFee) : null,
      updatedAt: new Date().toISOString(),
    };
    _gasCache = { data, fetchedAt: now };
    return data;
  } catch (err) {
    console.warn("[market-context] ETH gas fetch failed:", err);
    return _gasCache?.data ?? null;
  }
}

/**
 * Generic DefiLlama protocol reserves fetcher.
 *
 * Many DeFi-native stablecoins (Frax, Liquity LUSD, Aave GHO, Curve crvUSD)
 * are 100% on-chain — their backing is verifiable as collateral inside the
 * protocol's contracts. DefiLlama indexes that collateral live via its
 * `/protocol/{slug}` endpoint.
 *
 * This module is a thin shared adapter so each protocol fetcher just supplies
 * a slug + a symbol→category map. No per-protocol HTTP plumbing needed.
 */

import type { ReserveSnapshot, ReserveAssetCategory } from '../../../shared/reserves';
import { toIsoSafe } from '../safe-date';

type LlamaProtocolResponse = {
  name: string;
  tokensInUsd?: Array<{ date: number; tokens: Record<string, number> }>;
};

type FetcherConfig = {
  ticker: string;
  protocolSlug: string;       // DefiLlama protocol slug (e.g. 'frax', 'liquity-v1')
  sourceUrl: string;          // Public URL for "Source" link in UI
  symbolMap?: Record<string, ReserveAssetCategory>;
  // Plain-English description of what the protocol does. Shown under the
  // composition bar — keep concise.
  summary: string;
};

// Conservative defaults if the protocol-specific map doesn't cover a symbol.
// Anything not matched here lands in 'other'.
const DEFAULT_SYMBOL_CATEGORY: Record<string, ReserveAssetCategory> = {
  // Crypto collateral
  WETH: 'crypto_collateral',
  ETH: 'crypto_collateral',
  WSTETH: 'crypto_collateral',
  RETH: 'crypto_collateral',
  STETH: 'crypto_collateral',
  WBTC: 'crypto_collateral',
  CBETH: 'crypto_collateral',
  // Stablecoin collateral
  USDC: 'stablecoin_collateral',
  USDT: 'stablecoin_collateral',
  DAI: 'stablecoin_collateral',
  USDP: 'stablecoin_collateral',
  USDS: 'stablecoin_collateral',
  PYUSD: 'stablecoin_collateral',
  // RWA / T-bill modules
  USYC: 'tbills',
  USDM: 'tbills',
};

function categorise(symbol: string, override?: Record<string, ReserveAssetCategory>): ReserveAssetCategory {
  const upper = symbol.toUpperCase();
  if (override?.[upper]) return override[upper];
  if (DEFAULT_SYMBOL_CATEGORY[upper]) return DEFAULT_SYMBOL_CATEGORY[upper];
  if (upper.startsWith('RWA')) return 'rwa';
  if (upper.includes('TBILL') || upper.includes('T-BILL')) return 'tbills';
  return 'other';
}

export async function fetchDefiLlamaProtocol(config: FetcherConfig): Promise<ReserveSnapshot | null> {
  const url = `https://api.llama.fi/protocol/${config.protocolSlug}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.warn(`[reserves/${config.protocolSlug}] fetch failed:`, (err as Error).message);
    return null;
  }
  if (!res.ok) {
    console.warn(`[reserves/${config.protocolSlug}] HTTP ${res.status}`);
    return null;
  }

  let body: LlamaProtocolResponse;
  try {
    body = (await res.json()) as LlamaProtocolResponse;
  } catch (err) {
    console.warn(`[reserves/${config.protocolSlug}] JSON parse failed:`, (err as Error).message);
    return null;
  }

  const latest = body.tokensInUsd?.[body.tokensInUsd.length - 1];
  if (!latest?.tokens) {
    console.warn(`[reserves/${config.protocolSlug}] no tokensInUsd in response`);
    return null;
  }

  const buckets: Partial<Record<ReserveAssetCategory, number>> = {};
  let total = 0;
  for (const [symbol, usd] of Object.entries(latest.tokens)) {
    if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) continue;
    const cat = categorise(symbol, config.symbolMap);
    buckets[cat] = (buckets[cat] ?? 0) + usd;
    total += usd;
  }
  if (total <= 0) {
    console.warn(`[reserves/${config.protocolSlug}] aggregate USD is zero`);
    return null;
  }

  const composition: Partial<Record<ReserveAssetCategory, number>> = {};
  for (const [k, v] of Object.entries(buckets)) {
    composition[k as ReserveAssetCategory] = Number(((v as number) / total * 100).toFixed(2));
  }

  return {
    composition,
    totalUsd: Math.round(total),
    asOf: toIsoSafe(latest.date * 1000),
    fetchedAt: new Date().toISOString(),
    confidence: 'on_chain',
    attestor: null,
    sourceUrl: config.sourceUrl,
    summary: config.summary,
  };
}

// ── Per-issuer wrappers ────────────────────────────────────────────────────

export async function fetchFraxReserves(): Promise<ReserveSnapshot | null> {
  return fetchDefiLlamaProtocol({
    ticker: 'FRAX',
    protocolSlug: 'frax-finance',
    sourceUrl: 'https://defillama.com/protocol/frax-finance',
    summary: 'FRAX collateral is held in the AMO contracts. Backing composition is verifiable on-chain across Ethereum and Fraxtal.',
  });
}

export async function fetchLusdReserves(): Promise<ReserveSnapshot | null> {
  return fetchDefiLlamaProtocol({
    ticker: 'LUSD',
    protocolSlug: 'liquity-v1',
    sourceUrl: 'https://defillama.com/protocol/liquity-v1',
    summary: 'LUSD is backed exclusively by ETH locked in Liquity Troves at minimum 110% collateralisation. No governance, no oracles for redemption.',
  });
}

export async function fetchGhoReserves(): Promise<ReserveSnapshot | null> {
  return fetchDefiLlamaProtocol({
    ticker: 'GHO',
    protocolSlug: 'aave-v3',
    sourceUrl: 'https://defillama.com/protocol/aave-v3',
    summary: 'GHO is minted against Aave V3 collateral — borrowers deposit ETH, stablecoins, LSTs etc. and mint GHO against their position.',
  });
}

export async function fetchCrvUsdReserves(): Promise<ReserveSnapshot | null> {
  return fetchDefiLlamaProtocol({
    ticker: 'crvUSD',
    protocolSlug: 'curve-finance',
    sourceUrl: 'https://defillama.com/protocol/curve-finance',
    summary: 'crvUSD uses LLAMMA — a soft-liquidation AMM. Backing is verifiable on-chain across the protocol\'s collateral markets.',
  });
}

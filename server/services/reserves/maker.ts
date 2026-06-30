/**
 * Sky reserves fetcher — covers USDS.
 *
 * Data path: DeFiLlama's protocol API exposes per-token collateral for the
 * MakerDAO / Sky protocol, including the live composition of the PSM, the
 * savings vault, and RWA allocations. No API key required.
 *
 *   https://api.llama.fi/protocol/makerdao
 *
 * Confidence: 'on_chain' — every token in the breakdown is verifiable by an
 * Ethereum block explorer call to the relevant Sky contract. DeFiLlama is
 * just a polling layer on top of the same RPC reads we'd do ourselves.
 */

import type { ReserveSnapshot, ReserveAssetCategory } from '../../../shared/reserves';
import { toIsoSafe } from '../safe-date';

// DeFiLlama protocol slug. There's no official stable "USDS" protocol slug
// yet because Sky shipped recently — falling back to maker for both means
// we report combined collateral, which is roughly correct since DAI and USDS
// are 1:1 redeemable through the Sky USDS↔DAI converter.
const MAKER_PROTOCOL_URL = 'https://api.llama.fi/protocol/makerdao';

type LlamaProtocolResponse = {
  name: string;
  tvl?: Array<{ date: number; totalLiquidityUSD: number }>;
  // Token-level historical TVL keyed by token symbol.
  tokensInUsd?: Array<{ date: number; tokens: Record<string, number> }>;
  // Latest snapshot of which token sits in which contract.
  currentChainTvls?: Record<string, number>;
};

// Maker / Sky collateral symbols → our canonical asset categories.
// Anything not in this map is bucketed as 'other'.
const SYMBOL_CATEGORY: Record<string, ReserveAssetCategory> = {
  // Crypto collateral
  WETH: 'crypto_collateral',
  ETH: 'crypto_collateral',
  WSTETH: 'crypto_collateral',
  RETH: 'crypto_collateral',
  WBTC: 'crypto_collateral',
  // Stablecoin collateral (PSM modules)
  USDC: 'stablecoin_collateral',
  USDP: 'stablecoin_collateral',
  GUSD: 'stablecoin_collateral',
  USDS: 'stablecoin_collateral',
  SUSDS: 'stablecoin_collateral',
  PYUSD: 'stablecoin_collateral',
  // RWA tokens (T-bill vaults run by BlockTower / Monetalis / etc.)
  RWA001: 'rwa', RWA002: 'rwa', RWA003: 'rwa', RWA004: 'rwa', RWA005: 'rwa',
  RWA006: 'rwa', RWA007: 'rwa', RWA008: 'rwa', RWA009: 'rwa', RWA010: 'rwa',
  RWA011: 'rwa', RWA012: 'rwa', RWA013: 'rwa', RWA014: 'rwa', RWA015: 'rwa',
};

function categoriseSymbol(sym: string): ReserveAssetCategory {
  const upper = sym.toUpperCase();
  if (SYMBOL_CATEGORY[upper]) return SYMBOL_CATEGORY[upper];
  if (upper.startsWith('RWA')) return 'rwa';
  // Sky has tokenised T-bill modules with names like "SKY-T-BILL-..."
  if (upper.includes('TBILL') || upper.includes('T-BILL')) return 'tbills';
  return 'other';
}

export async function fetchMakerReserves(): Promise<ReserveSnapshot | null> {
  let res: Response;
  try {
    res = await fetch(MAKER_PROTOCOL_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.warn('[reserves/maker] fetch failed:', (err as Error).message);
    return null;
  }
  if (!res.ok) {
    console.warn(`[reserves/maker] HTTP ${res.status}`);
    return null;
  }

  let body: LlamaProtocolResponse;
  try {
    body = (await res.json()) as LlamaProtocolResponse;
  } catch (err) {
    console.warn('[reserves/maker] JSON parse failed:', (err as Error).message);
    return null;
  }

  // Pick the latest token-level snapshot. DeFiLlama orders chronologically.
  const latest = body.tokensInUsd?.[body.tokensInUsd.length - 1];
  if (!latest?.tokens) {
    console.warn('[reserves/maker] no tokensInUsd in response');
    return null;
  }

  // Sum into our buckets.
  const buckets: Partial<Record<ReserveAssetCategory, number>> = {};
  let total = 0;
  for (const [symbol, usd] of Object.entries(latest.tokens)) {
    if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) continue;
    const cat = categoriseSymbol(symbol);
    buckets[cat] = (buckets[cat] ?? 0) + usd;
    total += usd;
  }
  if (total <= 0) {
    console.warn('[reserves/maker] aggregate USD total is zero');
    return null;
  }

  // Convert raw USD to percentages.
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
    sourceUrl: 'https://defillama.com/protocol/makerdao',
    summary:
      'USDS is backed by on-chain collateral managed by the Sky protocol. ' +
      'Every position is verifiable on Ethereum without trusting an issuer.',
  };
}

export async function fetchUsdsReserves(): Promise<ReserveSnapshot | null> {
  return fetchMakerReserves();
}

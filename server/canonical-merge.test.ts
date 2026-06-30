/**
 * Unit tests for the canonical stablecoin merge.
 *
 * Invariants from CLAUDE.md / the CANONICAL MERGE comment block:
 *
 *  1. Multiple same-ticker on-chain deployment rows collapse to ONE canonical row.
 *  2. Market cap is NOT summed — merged mcap == single parent mcap (not the N× sum).
 *  3. Chains are UNIONed across all variants.
 *  4. Canonical primary is chosen by lowest variantPenalty (un-stripped, non-bridged
 *     name wins), then by highest marketCap as a tiebreaker.
 *  5. Issuer is coalesced: first non-null across the group, with curated fallback
 *     (e.g. USDT → "Tether Limited" even when the upstream field is blank).
 *
 * These are pure-function tests — no DB, no network, fully deterministic.
 */

import { describe, it, expect } from 'vitest';
import {
  collapseToCanonical,
  unionChains,
  mergeAssetRows,
  canonicalKey,
  variantPenalty,
  coalesceIssuer,
  type StablecoinLiveData,
} from './routers/stablecoins';

// ─── Fixture helpers ──────────────────────────────────────────────────────────

function makeCoin(overrides: Partial<StablecoinLiveData> & { ticker: string; name: string }): StablecoinLiveData {
  return {
    id: overrides.id ?? `id-${overrides.ticker}-${overrides.name}`,
    slug: overrides.slug ?? overrides.ticker.toLowerCase(),
    coinGeckoId: overrides.coinGeckoId ?? overrides.ticker.toLowerCase(),
    ticker: overrides.ticker,
    name: overrides.name,
    price: overrides.price ?? 1.0,
    marketCap: overrides.marketCap ?? 100_000_000,
    volume24h: overrides.volume24h ?? 1_000_000,
    circulatingSupply: overrides.circulatingSupply ?? 100_000_000,
    totalSupply: overrides.totalSupply ?? null,
    priceChange24h: overrides.priceChange24h ?? 0,
    priceChangePercentage24h: overrides.priceChangePercentage24h ?? 0,
    imageUrl: overrides.imageUrl ?? '',
    backingType: overrides.backingType ?? 'Fiat',
    blockchain: overrides.blockchain ?? [],
    targetCurrency: overrides.targetCurrency ?? 'USD',
    pegDeviation: overrides.pegDeviation ?? 0,
    pegStabilityScore: overrides.pegStabilityScore ?? 100,
    continent: overrides.continent ?? 'Global',
    lastUpdated: overrides.lastUpdated ?? null,
    issuer: overrides.issuer ?? null,
    country: overrides.country ?? null,
    dormant: overrides.dormant ?? false,
    status: overrides.status ?? 'active',
    regulatoryStatus: overrides.regulatoryStatus ?? null,
    defiLlamaId: overrides.defiLlamaId ?? undefined,
  };
}

// ─── USDT fixture: canonical parent + 3 bridge/chain variants ────────────────
// Each variant carries the SAME 110B parent mcap (as CoinGecko reports it).
const USDT_PARENT_MCAP = 110_000_000_000;

const usdtParent = makeCoin({
  id: 'tether',
  ticker: 'USDT',
  name: 'Tether',
  coinGeckoId: 'tether',
  marketCap: USDT_PARENT_MCAP,
  blockchain: ['Ethereum', 'Tron'],
  issuer: 'Tether Limited',
});

const usdtOsmosis = makeCoin({
  id: 'allUSDT',
  ticker: 'USDT',
  name: 'Osmosis allUSDT',
  coinGeckoId: 'tether-on-osmosis',
  marketCap: USDT_PARENT_MCAP, // same parent mcap, NOT additive
  blockchain: ['Osmosis'],
  issuer: null,
});

const usdtMapBridged = makeCoin({
  id: 'map-usdt',
  ticker: 'USDT',
  name: 'Map Bridged USDT (Map)',
  coinGeckoId: 'tether-on-map',
  marketCap: USDT_PARENT_MCAP,
  blockchain: ['Map Protocol'],
  issuer: null,
});

const usdtPulse = makeCoin({
  id: 'usdt-pulsechain',
  ticker: 'USDT',
  name: 'Tether on PulseChain',
  coinGeckoId: 'tether-on-pulsechain',
  marketCap: USDT_PARENT_MCAP,
  blockchain: ['PulseChain'],
  issuer: null,
});

// ─── Test suite ───────────────────────────────────────────────────────────────

describe('collapseToCanonical', () => {
  it('collapses 4 USDT deployment rows to ONE canonical row', () => {
    const rows = [usdtParent, usdtOsmosis, usdtMapBridged, usdtPulse];
    const result = collapseToCanonical(rows);

    expect(result).toHaveLength(1);
    expect(result[0]?.ticker).toBe('USDT');
  });

  it('does NOT sum mcap across variants — merged mcap equals the parent mcap', () => {
    const rows = [usdtParent, usdtOsmosis, usdtMapBridged, usdtPulse];
    const result = collapseToCanonical(rows);

    // The bug this guards against: 4 rows × 110B = 440B. Must stay 110B.
    expect(result[0]?.marketCap).toBe(USDT_PARENT_MCAP);
    expect(result[0]?.marketCap).not.toBe(USDT_PARENT_MCAP * 4);
  });

  it('UNIONs chains across all variants', () => {
    const rows = [usdtParent, usdtOsmosis, usdtMapBridged, usdtPulse];
    const result = collapseToCanonical(rows);
    const chains = result[0]?.blockchain ?? [];

    // All unique chains across every deployment row must appear
    expect(chains).toContain('Ethereum');
    expect(chains).toContain('Tron');
    expect(chains).toContain('Osmosis');
    expect(chains).toContain('Map Protocol');
    expect(chains).toContain('PulseChain');
  });

  it('deduplicates chains that appear in multiple variant rows', () => {
    const a = makeCoin({ ticker: 'USDC', name: 'USD Coin', blockchain: ['Ethereum', 'Solana'] });
    const b = makeCoin({ ticker: 'USDC', name: 'Bridged USDC', blockchain: ['Ethereum', 'Polygon'] });
    const result = collapseToCanonical([a, b]);
    const chains = result[0]?.blockchain ?? [];

    // Ethereum must appear exactly once
    expect(chains.filter((c) => c === 'Ethereum')).toHaveLength(1);
    expect(chains).toContain('Solana');
    expect(chains).toContain('Polygon');
  });

  it('picks the un-bridged/un-suffixed name as canonical primary', () => {
    const rows = [usdtOsmosis, usdtMapBridged, usdtParent, usdtPulse]; // parent not first
    const result = collapseToCanonical(rows);

    // "Tether" has lower variantPenalty than "Osmosis allUSDT" or "Map Bridged USDT (Map)"
    expect(result[0]?.name).toBe('Tether');
    expect(result[0]?.coinGeckoId).toBe('tether');
  });

  it('returns distinct assets for different tickers unchanged', () => {
    const usdc = makeCoin({ ticker: 'USDC', name: 'USD Coin', coinGeckoId: 'usd-coin', marketCap: 30_000_000_000 });
    const dai  = makeCoin({ ticker: 'DAI',  name: 'Dai',      coinGeckoId: 'dai',       marketCap:  5_000_000_000 });
    const result = collapseToCanonical([usdc, dai]);

    expect(result).toHaveLength(2);
    const tickers = result.map((r) => r.ticker).sort();
    expect(tickers).toEqual(['DAI', 'USDC']);
  });

  it('carries the coalesced issuer onto the canonical row', () => {
    // parent row has blank issuer; sibling has it filled
    const parent  = makeCoin({ ticker: 'USDC', name: 'USD Coin',      coinGeckoId: 'usd-coin',       issuer: null,    blockchain: ['Ethereum'] });
    const sibling = makeCoin({ ticker: 'USDC', name: 'Bridged USDC',  coinGeckoId: 'usd-coin-poly',  issuer: 'Circle', blockchain: ['Polygon']  });
    const result = collapseToCanonical([parent, sibling]);

    expect(result[0]?.issuer).toBe('Circle');
  });

  it('resolves issuer via curated fallback when all rows have null issuer (USDT case)', () => {
    const noIssuer = makeCoin({ ticker: 'USDT', name: 'Tether', coinGeckoId: 'tether', issuer: null });
    const result = collapseToCanonical([noIssuer]);

    // resolveIssuer maps USDT → 'Tether Limited'
    expect(result[0]?.issuer).toBe('Tether Limited');
  });

  it('handles a single row with no variants — returns it as-is (mcap unchanged)', () => {
    const single = makeCoin({ ticker: 'FDUSD', name: 'First Digital USD', coinGeckoId: 'first-digital-usd', marketCap: 2_000_000_000 });
    const result = collapseToCanonical([single]);

    expect(result).toHaveLength(1);
    expect(result[0]?.marketCap).toBe(2_000_000_000);
  });
});

describe('unionChains', () => {
  it('returns empty array for no coins', () => {
    expect(unionChains([])).toEqual([]);
  });

  it('returns chains from a single coin', () => {
    const coin = makeCoin({ ticker: 'USDT', name: 'Tether', blockchain: ['Ethereum', 'Tron'] });
    expect(unionChains([coin])).toEqual(['Ethereum', 'Tron']);
  });

  it('unions chains across multiple coins, deduplicating case-insensitively', () => {
    const a = makeCoin({ ticker: 'USDT', name: 'Tether',        blockchain: ['Ethereum', 'Tron'] });
    const b = makeCoin({ ticker: 'USDT', name: 'USDT (Osmosis)', blockchain: ['Osmosis', 'ethereum'] }); // lowercase dup
    const chains = unionChains([a, b]);

    // 'Ethereum' appears in both but 'ethereum' (lowercase) is the dup — should appear once
    expect(chains.filter((c) => c.toLowerCase() === 'ethereum')).toHaveLength(1);
    expect(chains).toContain('Tron');
    expect(chains).toContain('Osmosis');
  });
});

describe('canonicalKey', () => {
  it('upper-cases the ticker', () => {
    expect(canonicalKey('usdt')).toBe('USDT');
  });

  it('extracts the ticker from a "Name (SYMBOL)" label format', () => {
    // Some sources encode the ticker as "Tether (USDT)" — extractSymbolFromLabel
    // pulls the parenthesised part as the canonical symbol.
    expect(canonicalKey('Tether (USDT)')).toBe('USDT');
  });

  it('strips .E suffix (bridged variant)', () => {
    expect(canonicalKey('EURC.E')).toBe('EURC');
  });

  it('strips USDT0 → USDT', () => {
    expect(canonicalKey('USDT0')).toBe('USDT');
  });

  it('handles collision splits — different coingeckoIds under same ticker get different keys', () => {
    const mountainKey = canonicalKey('USDM', 'mountain-protocol-usdm');
    const megaKey     = canonicalKey('USDM', 'megausd');

    expect(mountainKey).not.toBe(megaKey);
    expect(mountainKey).toContain('USDM');
    expect(megaKey).toContain('USDM');
  });

  it('without a registered split, same ticker → same key regardless of coingeckoId', () => {
    const k1 = canonicalKey('USDT', 'tether');
    const k2 = canonicalKey('USDT', 'tether-on-osmosis');

    expect(k1).toBe(k2);
    expect(k1).toBe('USDT');
  });
});

describe('variantPenalty', () => {
  it('canonical parent has lower penalty than a bridged variant', () => {
    const parent  = makeCoin({ ticker: 'USDT', name: 'Tether',              coinGeckoId: 'tether' });
    const bridged = makeCoin({ ticker: 'USDT', name: 'Map Bridged USDT (Map)', coinGeckoId: 'tether-on-map' });

    expect(variantPenalty(parent)).toBeLessThan(variantPenalty(bridged));
  });

  it('name without variant markers has lower penalty than one with [Old]', () => {
    const current = makeCoin({ ticker: 'USD1', name: 'USD1',       coinGeckoId: 'usd1' });
    const old     = makeCoin({ ticker: 'USD1', name: 'USD1 [Old]', coinGeckoId: 'usd1-old' });

    expect(variantPenalty(current)).toBeLessThan(variantPenalty(old));
  });

  it('hyphenated coingeckoId increases penalty vs clean id', () => {
    const clean    = makeCoin({ ticker: 'DAI', name: 'Dai',               coinGeckoId: 'dai' });
    const hyphen   = makeCoin({ ticker: 'DAI', name: 'Dai on PulseChain', coinGeckoId: 'dai-on-pulsechain' });

    expect(variantPenalty(clean)).toBeLessThan(variantPenalty(hyphen));
  });
});

describe('mergeAssetRows (detail-side merge)', () => {
  // mergeAssetRows works on raw CoinRow-shaped objects (the DB row)
  function makeRawRow(overrides: {
    id?: string; name: string; ticker: string; coingeckoId?: string;
    live?: number; marketCap?: string; blockchains?: string; contractAddresses?: string;
    issuer?: string | null;
  }) {
    return {
      id: overrides.id ?? `raw-${overrides.ticker}`,
      name: overrides.name,
      ticker: overrides.ticker,
      coingeckoId: overrides.coingeckoId ?? overrides.ticker.toLowerCase(),
      live: overrides.live ?? 1,
      marketCap: overrides.marketCap ?? '100000000',
      blockchains: overrides.blockchains ?? null,
      contractAddresses: overrides.contractAddresses ?? null,
      issuer: overrides.issuer ?? null,
      entityType: null,
    };
  }

  it('returns null for empty input', () => {
    expect(mergeAssetRows([])).toBeNull();
  });

  it('picks the single row as primary when only one row exists', () => {
    const row = makeRawRow({ name: 'Tether', ticker: 'USDT' });
    const result = mergeAssetRows([row]);

    expect(result).not.toBeNull();
    expect(result?.primary.name).toBe('Tether');
  });

  it('picks the canonical (non-bridged) row as primary', () => {
    const parent  = makeRawRow({ name: 'Tether',              ticker: 'USDT', coingeckoId: 'tether' });
    const bridged = makeRawRow({ name: 'Osmosis allUSDT',     ticker: 'USDT', coingeckoId: 'tether-on-osmosis' });
    const result  = mergeAssetRows([bridged, parent]); // bridged first

    expect(result?.primary.name).toBe('Tether');
  });

  it('unions chains from all rows', () => {
    const row1 = makeRawRow({ name: 'Tether', ticker: 'USDT', blockchains: '["Ethereum","Tron"]' });
    const row2 = makeRawRow({ name: 'Osmosis allUSDT', ticker: 'USDT', blockchains: '["Osmosis"]' });
    const result = mergeAssetRows([row1, row2]);

    expect(result?.chains).toContain('Ethereum');
    expect(result?.chains).toContain('Tron');
    expect(result?.chains).toContain('Osmosis');
  });

  it('deduplicates chains case-insensitively across rows', () => {
    const row1 = makeRawRow({ name: 'USDC', ticker: 'USDC', blockchains: '["Ethereum","Solana"]' });
    const row2 = makeRawRow({ name: 'Bridged USDC', ticker: 'USDC', blockchains: '["ethereum","Polygon"]' });
    const result = mergeAssetRows([row1, row2]);
    const ethChains = (result?.chains ?? []).filter((c) => c.toLowerCase() === 'ethereum');

    expect(ethChains).toHaveLength(1);
  });

  it('aggregates contract addresses from all rows', () => {
    const row1 = makeRawRow({
      name: 'Tether', ticker: 'USDT',
      contractAddresses: JSON.stringify([{ chain: 'Ethereum', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7' }]),
    });
    const row2 = makeRawRow({
      name: 'Osmosis allUSDT', ticker: 'USDT',
      contractAddresses: JSON.stringify([{ chain: 'Osmosis', address: 'ibc/osmosis-usdt' }]),
    });
    const result = mergeAssetRows([row1, row2]);
    const chains = (result?.contracts ?? []).map((c: any) => c.chain);

    expect(chains).toContain('Ethereum');
    expect(chains).toContain('Osmosis');
  });

  it('prefers live rows over non-live rows as primary', () => {
    const live    = makeRawRow({ name: 'Tether', ticker: 'USDT', live: 1 });
    const nonLive = makeRawRow({ name: 'Tether Old', ticker: 'USDT', live: 0 });
    const result  = mergeAssetRows([nonLive, live]);

    expect(result?.primary.live).toBe(1);
  });
});

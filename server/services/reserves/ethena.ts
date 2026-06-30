/**
 * Ethena reserves fetcher — covers USDe.
 *
 * USDe is a "synthetic dollar" — the protocol holds long spot ETH/BTC/stETH
 * positions and runs short perp positions of equal notional size, making the
 * net dollar exposure delta-neutral. The "reserve" is therefore the underlying
 * spot+short hedge stack rather than cash + T-bills.
 *
 * Data path: Ethena publishes the live composition on its transparency page
 * (https://app.ethena.fi/dashboards/transparency). v1 ships a hand-curated
 * snapshot reflecting the typical composition.
 *
 * Confidence: self_reported — there's no third-party attestor cadence yet.
 */

import type { ReserveSnapshot } from '../../../shared/reserves';

const ETHENA_TRANSPARENCY_URL = 'https://app.ethena.fi/dashboards/transparency';

const USDE_SNAPSHOT: ReserveSnapshot = {
  composition: {
    // Composition shifts based on market conditions. Indicative weights:
    crypto_collateral: 60,  // Spot ETH + stETH + LSTs (the long leg)
    stablecoin_collateral: 25, // Stablecoin float for off-CEX liquidity
    bitcoin: 15,            // BTC spot delta-hedged against perp shorts
  },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'self_reported',
  attestor: null,
  sourceUrl: ETHENA_TRANSPARENCY_URL,
  custodians: [
    { name: 'Copper.co (off-exchange settlement)' },
    { name: 'Ceffu (Binance custody)' },
    { name: 'Fireblocks' },
  ],
  summary:
    'USDe is delta-neutral: long spot ETH/BTC/stETH hedged with equivalent perp shorts. Reserve composition is published live on Ethena\'s transparency dashboard — no third-party attestor.',
};

export async function fetchUsdeReserves(): Promise<ReserveSnapshot | null> {
  return USDE_SNAPSHOT;
}

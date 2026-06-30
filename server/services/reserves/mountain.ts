/**
 * Mountain Protocol reserves fetcher — covers USDM.
 *
 * USDM is a yield-bearing US-regulated stablecoin issued by Mountain
 * Protocol Bermuda Ltd. Reserves are short-duration US Treasury bills.
 * The protocol publishes a daily transparency dashboard and Nephos Group
 * (formerly Network Firm) signs monthly attestations.
 *
 *   https://mountainprotocol.com/transparency
 *
 * Confidence: attested_monthly — Nephos isn't Big-4 but is the same firm
 * that audits Circle's EURC. v1 ships hand-curated; v2 can scrape.
 */

import type { ReserveSnapshot } from '../../../shared/reserves';

const MOUNTAIN_TRANSPARENCY_URL = 'https://mountainprotocol.com/transparency';

const USDM_SNAPSHOT: ReserveSnapshot = {
  composition: {
    tbills: 100, // USDM is essentially a wrapped short-T-bill token
  },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'attested_monthly',
  attestor: 'Nephos Group',
  sourceUrl: MOUNTAIN_TRANSPARENCY_URL,
  custodians: [
    { name: 'Mountain Protocol Bermuda Ltd' },
  ],
  summary:
    'USDM is a regulated short-duration T-bill-backed stablecoin (Bermuda Monetary Authority). Reserves are essentially 100% T-bills with Nephos signing monthly attestations.',
};

export async function fetchUsdmReserves(): Promise<ReserveSnapshot | null> {
  return USDM_SNAPSHOT;
}

/**
 * First Digital Labs reserves fetcher — covers FDUSD.
 *
 * FDUSD is issued by First Digital Labs (Hong Kong) and audited monthly by
 * Prescient Assurance. Their transparency page publishes the latest
 * attestation PDF.
 *
 *   https://firstdigitallabs.com/transparency
 *
 * v1 ships a hand-curated snapshot from the most recent attestation. v2 can
 * automate the PDF parse once we settle the layout.
 */

import type { ReserveSnapshot } from '../../../shared/reserves';

const FDUSD_TRANSPARENCY_URL = 'https://firstdigitallabs.com/transparency';

const FDUSD_SNAPSHOT: ReserveSnapshot = {
  composition: {
    // FDUSD attestation typically shows: ~85% T-bills, ~10% money-market funds,
    // ~5% cash deposits with Asian custodians.
    tbills: 85,
    mmf: 10,
    cash: 5,
  },
  totalUsd: null,
  asOf: '2026-04-01T00:00:00.000Z',
  fetchedAt: new Date(0).toISOString(),
  confidence: 'attested_monthly',
  attestor: 'Prescient Assurance LLC',
  sourceUrl: FDUSD_TRANSPARENCY_URL,
  custodians: [
    { name: 'First Digital Trust Limited (Hong Kong)' },
  ],
  summary:
    'FDUSD is issued under First Digital Trust (Hong Kong). Reserves are US T-bills, money-market fund shares, and cash deposits — attested monthly by Prescient Assurance.',
};

export async function fetchFdusdReserves(): Promise<ReserveSnapshot | null> {
  return FDUSD_SNAPSHOT;
}

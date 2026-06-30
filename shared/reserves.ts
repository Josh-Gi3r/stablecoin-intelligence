/**
 * Stablecoin reserve composition types. Shared between server fetchers and
 * the client ReservesPanel component. Persisted as JSON text on
 * publicStablecoins.reserves.
 */

// Asset categories used in the stacked bar. Kept small + canonical so the
// legend stays readable. Per-issuer fetchers normalise their native labels
// into one of these.
export type ReserveAssetCategory =
  | 'cash'              // Bank deposits, demand accounts
  | 'tbills'            // US Treasury bills & notes
  | 'repo'              // Overnight reverse repurchase agreements
  | 'commercial_paper'  // CP and corporate bonds
  | 'mmf'               // Money market fund shares (Circle Reserve Fund)
  | 'crypto_collateral' // ETH, wstETH, WBTC backing (Maker / Ethena style)
  | 'stablecoin_collateral' // USDC / USDT used as collateral elsewhere
  | 'rwa'               // Real-world-asset tokens (T-bills via tokenised vaults)
  | 'gold'              // Physical gold or PAXG
  | 'bitcoin'           // BTC held directly
  | 'secured_loans'     // Loans collateralised by borrowers' assets
  | 'other';            // Anything that doesn't fit a bucket above

// Confidence tier — drives the colour-coded badge on the panel.
export type ReserveConfidence =
  | 'on_chain'          // Live RPC read, no trust required (DAI, USDS, TUSD)
  | 'big4_monthly'      // Big-4 firm (Deloitte/EY/KPMG/PwC) attests monthly
  | 'big4_quarterly'    // Same but quarterly cadence
  | 'attested_monthly'  // Non-big-4 attestor, monthly (BDO Italia for USDT)
  | 'attested_quarterly'
  | 'self_reported'     // Issuer-published dashboard, no third-party seal
  | 'unknown';          // We have no fresh signal at all

export type ReserveCustodian = {
  name: string;          // "BNY Mellon", "JPMorgan", "Cantor Fitzgerald"
  jurisdiction?: string; // ISO country / state where the assets sit
  percentOfReserves?: number; // 0-100, optional sub-breakdown
};

export type ReserveSnapshot = {
  // Composition by asset category, percentages summing to ~100. Categories
  // not present in this snapshot are simply omitted (no zero-padding required).
  composition: Partial<Record<ReserveAssetCategory, number>>;
  // Total backing in USD if the issuer publishes it. May be null when only
  // a percentage breakdown is available.
  totalUsd: number | null;
  // ISO timestamp the underlying data was published / observed. NOT the time
  // we fetched it — that's `fetchedAt`.
  asOf: string;
  // ISO timestamp our scheduler last successfully refreshed this snapshot.
  fetchedAt: string;
  // Trust tier — see ReserveConfidence above.
  confidence: ReserveConfidence;
  // Free-text attestor name when relevant (e.g. "Deloitte", "BDO Italia").
  attestor: string | null;
  // Public URL where a human can verify our numbers against the source.
  sourceUrl: string;
  // Optional bank / fund custodian breakdown.
  custodians?: ReserveCustodian[];
  // One-line plain-English summary. UI shows this under the bar. Useful for
  // unusual structures where the bar alone misleads (e.g. "Backed by ETH
  // delta-neutral hedged via perp shorts" for USDe).
  summary?: string;
};

// Human-readable label + tailwind colour for each category. Centralised so
// the panel and any future legend share the same palette.
export const RESERVE_CATEGORY_META: Record<
  ReserveAssetCategory,
  { label: string; color: string }
> = {
  cash:                  { label: 'Cash & Deposits',     color: 'bg-emerald-500' },
  tbills:                { label: 'T-Bills',             color: 'bg-blue-600' },
  repo:                  { label: 'Reverse Repo',        color: 'bg-indigo-500' },
  commercial_paper:      { label: 'Commercial Paper',    color: 'bg-violet-500' },
  mmf:                   { label: 'Money Market Fund',   color: 'bg-sky-500' },
  crypto_collateral:     { label: 'Crypto Collateral',   color: 'bg-orange-500' },
  stablecoin_collateral: { label: 'Stablecoin Backing',  color: 'bg-teal-500' },
  rwa:                   { label: 'RWA Tokens',          color: 'bg-amber-500' },
  gold:                  { label: 'Gold',                color: 'bg-yellow-500' },
  bitcoin:               { label: 'Bitcoin',             color: 'bg-orange-700' },
  secured_loans:         { label: 'Secured Loans',       color: 'bg-rose-500' },
  other:                 { label: 'Other',               color: 'bg-gray-500' },
};

// Badge metadata for the trust tier. Three tiers visually: green (verifiable
// or top-tier attestation), yellow (attested but self-disclosed cadence),
// red (issuer-only).
export const RESERVE_CONFIDENCE_META: Record<
  ReserveConfidence,
  { label: string; badgeClass: string; description: string }
> = {
  on_chain: {
    label: 'Live on-chain',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-500',
    description: 'Backing read directly from the blockchain in real time.',
  },
  big4_monthly: {
    label: 'Big-4 attested monthly',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-400',
    description: 'A Big-4 firm (Deloitte/EY/KPMG/PwC) attests these reserves every month.',
  },
  big4_quarterly: {
    label: 'Big-4 attested quarterly',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-400',
    description: 'A Big-4 firm attests these reserves every quarter.',
  },
  attested_monthly: {
    label: 'Attested monthly',
    badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-500',
    description: 'A licensed audit firm attests these reserves every month.',
  },
  attested_quarterly: {
    label: 'Attested quarterly',
    badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-500',
    description: 'A licensed audit firm attests these reserves every quarter.',
  },
  self_reported: {
    label: 'Self-reported',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-500',
    description: 'Numbers come from the issuer\'s own dashboard, not a third-party auditor.',
  },
  unknown: {
    label: 'Unverified',
    badgeClass: 'bg-gray-100 text-gray-700 border-gray-400',
    description: 'No fresh reserve data is currently available for this token.',
  },
};

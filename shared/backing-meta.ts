/** Backing-model metadata — powers the /backing dissection. */
export const BACKING_TYPES = [
  'Fiat-backed', 'T-bill / RWA', 'Crypto-backed', 'Synthetic', 'Algorithmic', 'Other',
] as const;
export type BackingType = (typeof BACKING_TYPES)[number];

export interface BackingMeta {
  blurb: string;
  risk: 'low' | 'moderate' | 'elevated' | 'high';
}

export const BACKING_META: Record<BackingType, BackingMeta> = {
  'Fiat-backed': {
    blurb: 'Backed 1:1 by cash and bank deposits held in reserve. The simplest model — risk is reserve transparency and the custodian bank.',
    risk: 'low',
  },
  'T-bill / RWA': {
    blurb: 'Backed by short-term government debt and tokenized real-world assets — often yield-bearing. Low credit risk, but redemption can be gated.',
    risk: 'low',
  },
  'Crypto-backed': {
    blurb: 'Over-collateralised by crypto and stabilised on-chain. Transparent and decentralised, but exposed to collateral volatility and liquidations.',
    risk: 'moderate',
  },
  'Synthetic': {
    blurb: 'Held to peg by delta-neutral derivatives (e.g. staked ETH plus short futures). Novel and capital-efficient, but funding-rate and venue dependent.',
    risk: 'elevated',
  },
  'Algorithmic': {
    blurb: 'Maintains the peg via supply algorithms with little or no hard collateral. Historically the riskiest model — several have collapsed.',
    risk: 'high',
  },
  'Other': {
    blurb: 'Backing model not yet classified.',
    risk: 'moderate',
  },
};

// URL slug per backing type (the labels contain spaces/slashes).
export const BACKING_SLUG: Record<BackingType, string> = {
  'Fiat-backed': 'fiat',
  'T-bill / RWA': 'rwa',
  'Crypto-backed': 'crypto',
  'Synthetic': 'synthetic',
  'Algorithmic': 'algorithmic',
  'Other': 'other',
};

export function backingFromSlug(slug: string): BackingType | null {
  const s = (slug || '').toLowerCase();
  const hit = (Object.entries(BACKING_SLUG) as [BackingType, string][]).find(([, v]) => v === s);
  return hit ? hit[0] : null;
}

export function normalizeBacking(bt?: string | null): BackingType {
  const b = (bt || '').toLowerCase();
  if (/tbill|t-bill|treasur|rwa|money.?market/.test(b)) return 'T-bill / RWA';
  if (/fiat/.test(b)) return 'Fiat-backed';
  if (/crypto/.test(b)) return 'Crypto-backed';
  if (/synth|delta/.test(b)) return 'Synthetic';
  if (/algo/.test(b)) return 'Algorithmic';
  return 'Other';
}

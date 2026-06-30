/**
 * Yield classification — discerns *real* stablecoin yield from *risky* yield.
 *
 * Two ways a stablecoin pays you:
 *   1. Hold-to-earn (native): the token accrues value by design, almost always
 *      from short-term government debt (tokenized T-bills / money-market funds).
 *      This is the closest thing to risk-free real yield.
 *   2. Deposit-to-earn (DeFi): you lend / LP the coin for an APY. Quality ranges
 *      from sustainable lending rates to incentive-pumped, thin, or leveraged
 *      pools that are often unsustainable.
 *
 * The tier reflects where the yield *comes from* and how durable it is — NOT the
 * size of the number. A 5% T-bill yield is safer than a 25% single-pool APY.
 */

export type YieldTier = 'tbill' | 'sustainable' | 'elevated' | 'speculative';
export type YieldRisk = 'low' | 'moderate' | 'elevated' | 'high';

export interface YieldClass {
  tier: YieldTier;
  label: string;
  risk: YieldRisk;
  /** hold-to-earn vs deposit-to-earn */
  mode: 'hold' | 'deposit';
  note: string;
}

const TIERS: Record<YieldTier, YieldClass> = {
  tbill: {
    tier: 'tbill', label: 'T-bill backed', risk: 'low', mode: 'hold',
    note: 'Yield comes from short-term government debt — the coin accrues by design. The closest thing to risk-free.',
  },
  sustainable: {
    tier: 'sustainable', label: 'Sustainable', risk: 'moderate', mode: 'deposit',
    note: 'Lending-rate yield on established, deep protocols — real, demand-driven. Smart-contract risk applies.',
  },
  elevated: {
    tier: 'elevated', label: 'Elevated', risk: 'elevated', mode: 'deposit',
    note: 'Above normal lending rates — fixed-yield (Pendle), LPs or incentives. Real, but watch lockups & impermanent loss.',
  },
  speculative: {
    tier: 'speculative', label: 'High-risk', risk: 'high', mode: 'deposit',
    note: 'Very high or thin-market APY — usually incentives, leverage or new protocols. Often unsustainable; treat with caution.',
  },
};

// Curated native yield-bearing tickers (tokenized treasuries / money-market /
// savings tokens that accrue value just by being held).
const KNOWN_NATIVE = new Set([
  'USDY', 'USYC', 'USTBL', 'EUTBL', 'JTRSY', 'OUSG', 'BUIDL', 'BIB01', 'BIBTA',
  'APYUSD', 'USDM', 'USDL', 'USDO', 'SYUSD', 'USDST', 'TBILL', 'TBLL', 'USTB',
  'VBILL', 'BENJI', 'WTGXX', 'JTRSY', 'CETES', 'GILTS', 'EUROB',
]);

/** Does this coin pay you just for holding it (native accrual)? */
export function isNativeYieldBearing(c: {
  ticker: string;
  backingType?: string | null;
  price?: number | null;
  targetCurrency?: string | null;
}): boolean {
  if (KNOWN_NATIVE.has((c.ticker || '').toUpperCase())) return true;
  const bt = (c.backingType || '').toLowerCase();
  if (/tbill|t-bill|treasur|money.?market|rwa/.test(bt)) return true;
  // Accruing price: a USD coin that persistently trades above peg in a plausible
  // band is accruing yield by design (not an anomaly / non-stable token).
  const p = c.price ?? 0;
  if ((c.targetCurrency || 'USD') === 'USD' && p >= 1.02 && p <= 1.6) return true;
  return false;
}

export function classifyYield(input: {
  native: boolean;
  defiApy: number;
  poolCount: number;
}): YieldClass {
  if (input.native) return TIERS.tbill;
  const { defiApy, poolCount } = input;
  if (defiApy > 18) return TIERS.speculative;     // implausibly high → incentives/leverage
  if (poolCount <= 1) return TIERS.speculative;   // single thin pool → fragile
  if (defiApy >= 8) return TIERS.elevated;        // above lending rates
  return TIERS.sustainable;                       // normal lending-rate yield, with depth
}

export { TIERS as YIELD_TIERS };

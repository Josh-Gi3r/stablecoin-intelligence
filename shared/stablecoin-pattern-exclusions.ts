/**
 * Pattern-based exclusion for stablecoins that should NEVER appear in our
 * directory regardless of what CoinGecko or DefiLlama say.
 *
 * Catches the long tail that's too big to list individually in
 * shared/stablecoin-overrides.ts:
 *
 *   - 200+ "Bridged USDT" / "Bridged USDC" / "Multichain X" / "Axelar X"
 *     variants (these are wrapped representations, not separate stablecoins)
 *   - Synthetic / staking wrappers (s* prefix patterns)
 *   - Gold and other commodity-backed tokens by name
 *   - Tokens with "Wrapped" or "Synthetic" in their name
 *
 * The whitelist of substring patterns and the matcher are intentionally
 * verbose so it's easy to audit what is and isn't excluded.
 */

const NAME_PATTERN_DENYLIST: RegExp[] = [
  // Bridge wrappers — every variant of "Bridged USDT/USDC" we've seen
  /\bbridged\s+(usd[tc]|dai|busd|tusd|usdp|usde|susde)\b/i,
  /\bbridge[d]?\s+(usd[tc]|dai|busd|tusd|usdp|usde|susde)\s*\(/i,
  /\b(rainbow|wormhole|axelar|stargate|celer|symbiosis|hashkey|kcc|lifi|map|allbridge|portal|across|jumper)\s+bridge[d]?\b/i,
  /\b(multichain|anyswap)\s+(usd[tc]|dai|busd)\b/i,
  /\b(arbitrum|optimism|polygon|avalanche|base|zksync|starknet|linea|scroll|mode|sonic|sophon|abstract|aurora|near|injective|opbnb|celo|gnosis|fantom|fuse|cronos|kava|core|harmony|ink|lisk|zkfair|sanko|swellchain|cyberconnect|degen|mantle|merlin|metis|moonbeam|moonriver|hyperliquid|pulsechain|thundercore|wemix|xdc|kaia|sui|aptos|telos|tac|krown|hela|venom|etherlink|hydra|fraxtal|grx chain|gravity|conflux|astar|tycoon|nibiru|ronin|berachain|sonic mainnet|treasure|saakuru|peaq|cluster|redbelly|morph|beam|bob network|unit zero|sophia)\s+bridged\b/i,
  /\b(l2|layer2|layer 2)\s+(standard\s+)?bridge[d]?\b/i,
  /\bstargate\b.*\b(usd[tc]|dai)\b/i,
  /\bstandard\s+bridged\b/i,
  /\bnear intents bridged\b/i,
  /\bpolygon hermez bridged\b/i,

  // Staking / restaking wrappers — yield-bearing derivatives, not the stable
  /\b(staked|wrapped staked|restaked)\s+(usde|usdc|usdt|dai|usds|frax)\b/i,
  /\bhydra bridged\s+susde\b/i,

  // Gold / silver / other commodity tokens by name
  /\b(gold|silver|platinum|palladium|copper)[\s-]?(token|coin|bar|backed)/i,
  /\b(xau|xag|xpt|xpd)[\s-]?(token|usd|gold|silver)/i,
  /\btether gold\b/i,
  /\bpax gold\b/i,
  /\bkinesis\s+(gold|silver)\b/i,
  /\bgoldcoin\b/i,
  /\bbarrick gold\b/i,
  /\bperth mint gold\b/i,
  /\baurus(gold|silver)?\b/i,
  /\bcache gold\b/i,
  /\bdgld\b/i,
  /\bdigital gold\b/i,
  /\bbits of gold\b/i, // "Bits of Gold ILS" — gold-backed despite ILS pegging language

  // Generic wrapper patterns
  /\bwrapped\s+(usd[tc]|dai|busd|tusd|usdp|usde|susde|stablecoin)\b/i,
  /\bsynthetic\s+(usd|eur|gbp|chf|jpy|krw)\b/i,

  // Algorithmic / dead pegs / known retired tokens
  /\bterrausd\b/i,
  /\b(ust|ustc)\b.*\b(classic|wormhole)\b/i,
  /\bneutrino\s+usd\b/i,

  // Pure governance / shares masquerading as stables
  /\bgovernance\s+token\b/i,

  // Jarvis Network synthetic FX tokens — no direct 1:1 fiat redemption
  /\bjarvis\b/i,

  // Overnight.fi yield products — rebasing yield wrappers, not 1:1 stablecoins
  /\bovernight\.fi\b/i,
  /\bovernight\s+(usd\+|usdt\+|dai\+)/i,

  // Moremoney USD — "not an actual stablecoin in the traditional sense"
  /\bmoremoney\b/i,

  // Venus lending receipt tokens (vBUSD, vUSDC, etc.) — cTokens, not stablecoins
  /^v(busd|usdc|usdt|dai|tusd|usdp)$/i,

  // LP tokens from Curve and similar AMMs
  /^lp-/i,
  /\blp\s+(token|coin)\b/i,

  // Compound cTokens (lending receipt tokens, not stablecoins)
  /^c(usdt|usdc|dai|busd|tusd|usdp|frax)$/i,

  // Aave aTokens (lending receipt tokens, not stablecoins)
  /^a(eth|arb|op|matic|avax|base)?(usdt|usdc|dai|busd|tusd|usdp|frax|usde)$/i,

  // Frapped / wrapped receipt tokens
  /^f(rapped|usdt|usdc)$/i,

  // Coffin Finance algorithmic tokens
  /\bcoffin\b/i,

  // Float Protocol floating stablecoin
  /\bfloat\s+protocol\b/i,
];

const TICKER_DENYLIST_PATTERNS: RegExp[] = [
  // Tickers prefixed with a chain name + USD* — these are bridged variants
  /^(arb|op|matic|bsc|bnb|base|zk|core|kava|near|wmtc|wormhole)\.?(usdt|usdc|dai|busd|tusd|usde)$/i,
  // Variants like USDT.E (Avalanche bridged), USDC.E
  /^(usd[tc]|dai|busd|tusd)\.[a-z]$/i,
  // "axl" Axelar wrapped: axlUSDC, axlUSDT
  /^axl(usd[tc]|dai|busd|tusd)$/i,
  // Multichain prefix: m.USDT, anyUSDT
  /^(m|any)(usd[tc]|dai|busd|tusd|usde)$/i,
];

/**
 * Returns a non-null reason string when the coin should be excluded.
 * Returns null when the coin passes pattern-based exclusion (still subject
 * to the ticker-based overrides in stablecoin-overrides.ts).
 */
export function checkPatternExclusion(
  name: string | null | undefined,
  ticker: string | null | undefined,
): string | null {
  const n = (name ?? '').trim();
  const t = (ticker ?? '').trim();

  for (const pattern of NAME_PATTERN_DENYLIST) {
    if (n && pattern.test(n)) {
      return `Excluded by name pattern: ${pattern.source}`;
    }
  }
  for (const pattern of TICKER_DENYLIST_PATTERNS) {
    if (t && pattern.test(t)) {
      return `Excluded by ticker pattern: ${pattern.source}`;
    }
  }
  return null;
}

export function isExcludedStablecoin(
  name: string | null | undefined,
  ticker: string | null | undefined,
): boolean {
  return checkPatternExclusion(name, ticker) !== null;
}

/**
 * Backing-type exclusion. Stablecoin Intelligence policy (per user direction): any USD/fiat-
 * pegged stablecoin is in — fiat, T-bill, crypto-collateralised (DAI/FRAX/
 * LUSD/GHO), algorithmic (USDD) and delta-neutral synthetic (USDe). ONLY
 * commodity-backed (gold/silver/oil) is out: it swings tens of percent in
 * USD terms, so it is not a stablecoin.
 *
 * Accepts the raw backingType string from any source — the classifier's
 * enum ('COMMODITY_BACKED', 'CRYPTO_BACKED'), the DefiLlama-derived label
 * ('algorithmic'), the seed's 'Fiat-backed' / 'Tokenized Treasury', or a
 * legacy free-text value ('Commodity'). Returns a reason string when the
 * backing type is disallowed, else null.
 */
export function checkBackingTypeExclusion(
  backingType: string | null | undefined,
): string | null {
  if (!backingType) return null;
  const b = backingType.toLowerCase();
  if (b.includes("commodity") || b.includes("gold") || b.includes("silver")) {
    return `Excluded backing type: commodity-backed ("${backingType}")`;
  }
  return null;
}

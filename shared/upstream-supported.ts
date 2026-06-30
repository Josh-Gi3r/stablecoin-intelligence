/**
 * Upstream integration config — the single source of truth for the "swap"
 * CTA and the conflict-disclosure mechanism.
 *
 * GUARDRAILS:
 *  1. The safety methodology stays public + pay-blind (see /safety/methodology).
 *  2. The swap CTA shows UNIFORMLY on every SUPPORTED coin page — never
 *     selectively for coins to push. The only honest reason to hide it
 *     is that the upstream can't actually swap the token.
 *  3. Any affiliated coin would carry a visible conflict disclosure and be
 *     graded by the same public method.
 */

// Tokens the upstream swap provider can swap. Update this list to match
// your provider's supported trading pairs.
export const UPSTREAM_SUPPORTED_TICKERS = new Set(['USDC', 'EURC', 'EURT', 'JPYC', 'TGBP', 'XSGD']);

export function isUpstreamSupported(ticker?: string | null): boolean {
  return !!ticker && UPSTREAM_SUPPORTED_TICKERS.has(ticker.toUpperCase());
}

// Coins issued by / affiliated with this platform — empty by default.
// Populate this and the coin page will render a conflict-of-interest disclosure.
export const UPSTREAM_AFFILIATED_TICKERS = new Set<string>([]);

export function isUpstreamAffiliated(ticker?: string | null): boolean {
  return !!ticker && UPSTREAM_AFFILIATED_TICKERS.has(ticker.toUpperCase());
}

export const UPSTREAM_SWAP_URL = 'https://example.com/swap';
export const UPSTREAM_SITE_URL = 'https://example.com';
export const UPSTREAM_TAGLINE =
  'Swap stablecoins instantly — gasless, non-custodial.';

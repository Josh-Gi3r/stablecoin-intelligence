/**
 * Stablecoin constants for Stablecoin Intelligence platform
 * Configuration for featured coins, display limits, and filtering
 */

// Featured stablecoins (always shown first)
export const FEATURED_STABLECOIN = 'IDRX'; // Indonesian Rupiah stablecoin
export const FEATURED_STABLECOINS = ['IDRX', 'USDC', 'USDT', 'DAI'];

// Display limits
export const TOP_VOLUME_COUNT = 5;
export const STABLECOIN_CARD_LIMIT = 8;
export const TICKER_ITEMS_LIMIT = 12;
export const NEWEST_LAUNCHES_COUNT = 1;
export const TOP_MARKET_CAP_COUNT = 1;

// Filtering thresholds
export const MIN_MARKET_CAP = 1000000; // $1M minimum
export const MIN_VOLUME_24H = 100000; // $100K minimum
export const MIN_LIQUIDITY = 500000; // $500K minimum

// Refresh intervals (milliseconds)
export const PRICE_REFRESH_INTERVAL = 30000; // 30 seconds
export const ARBITRAGE_REFRESH_INTERVAL = 30000; // 30 seconds
export const NEWS_REFRESH_INTERVAL = 300000; // 5 minutes

// Risk ratings
export const RISK_RATINGS = {
  'A+': { label: 'Excellent', color: 'green' },
  'A': { label: 'Very Good', color: 'green' },
  'B+': { label: 'Good', color: 'blue' },
  'B': { label: 'Fair', color: 'yellow' },
  'C': { label: 'Moderate Risk', color: 'orange' },
  'D': { label: 'High Risk', color: 'red' },
} as const;

// Stablecoin categories
export const STABLECOIN_CATEGORIES = {
  FIAT_BACKED: 'Fiat-Backed',
  CRYPTO_BACKED: 'Crypto-Backed',
  ALGORITHMIC: 'Algorithmic',
  COMMODITY_BACKED: 'Commodity-Backed',
  HYBRID: 'Hybrid',
} as const;

// Chain identifiers
export const SUPPORTED_CHAINS = [
  'ethereum',
  'polygon',
  'arbitrum',
  'optimism',
  'base',
  'avalanche',
  'bsc',
  'solana',
] as const;

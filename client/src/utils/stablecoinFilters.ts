/**
 * Utility functions for filtering and sorting stablecoins
 * Consolidates duplicate filtering logic from Home.tsx
 */

export interface Stablecoin {
  id: string;
  symbol: string;
  name: string;
  currentPrice: number;
  marketCap?: number | null;
  totalVolume?: number | null;
  priceChangePercentage24h?: number | null;
  sparklineIn7d?: { price: number[] } | null;
  atlDate?: string | null;
  [key: string]: any;
}

/**
 * Get top stablecoins by 24h volume
 * @param coins - Array of stablecoins
 * @param limit - Number of results to return
 * @param exclude - Array of symbols to exclude (e.g., ['IDRX', 'USDC'])
 * @returns Filtered and sorted array
 */
export function getTopByVolume(
  coins: Stablecoin[],
  limit: number,
  exclude: string[] = []
): Stablecoin[] {
  return coins
    .filter(c => !exclude.includes(c.symbol.toUpperCase()))
    .sort((a, b) => (b.totalVolume || 0) - (a.totalVolume || 0))
    .slice(0, limit);
}

/**
 * Get top stablecoins by market cap
 * @param coins - Array of stablecoins
 * @param limit - Number of results to return
 * @param exclude - Array of symbols to exclude
 * @returns Filtered and sorted array
 */
export function getTopByMarketCap(
  coins: Stablecoin[],
  limit: number,
  exclude: string[] = []
): Stablecoin[] {
  return coins
    .filter(c => !exclude.includes(c.symbol.toUpperCase()))
    .sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0))
    .slice(0, limit);
}

/**
 * Get newest stablecoins by ATL date (proxy for launch date)
 * @param coins - Array of stablecoins
 * @param limit - Number of results to return
 * @param exclude - Array of symbols to exclude
 * @returns Filtered and sorted array (newest first)
 */
export function getNewestLaunches(
  coins: Stablecoin[],
  limit: number,
  exclude: string[] = []
): Stablecoin[] {
  return coins
    .filter(c => c.atlDate && !exclude.includes(c.symbol.toUpperCase()))
    .sort((a, b) => {
      const dateA = a.atlDate ? new Date(a.atlDate).getTime() : 0;
      const dateB = b.atlDate ? new Date(b.atlDate).getTime() : 0;
      return dateB - dateA; // Newest first
    })
    .slice(0, limit);
}

/**
 * Find a specific stablecoin by symbol (case-insensitive)
 * @param coins - Array of stablecoins
 * @param symbol - Symbol to search for (e.g., 'IDRX')
 * @returns Stablecoin or undefined
 */
export function findBySymbol(
  coins: Stablecoin[],
  symbol: string
): Stablecoin | undefined {
  return coins.find(c => c.symbol.toUpperCase() === symbol.toUpperCase());
}

/**
 * Get stablecoins with positive price change in last 24h
 * @param coins - Array of stablecoins
 * @param limit - Number of results to return
 * @returns Filtered and sorted array (highest gain first)
 */
export function getTopGainers(
  coins: Stablecoin[],
  limit: number
): Stablecoin[] {
  return coins
    .filter(c => (c.priceChangePercentage24h || 0) > 0)
    .sort((a, b) => (b.priceChangePercentage24h || 0) - (a.priceChangePercentage24h || 0))
    .slice(0, limit);
}

/**
 * Get stablecoins with negative price change in last 24h
 * @param coins - Array of stablecoins
 * @param limit - Number of results to return
 * @returns Filtered and sorted array (biggest loss first)
 */
export function getTopLosers(
  coins: Stablecoin[],
  limit: number
): Stablecoin[] {
  return coins
    .filter(c => (c.priceChangePercentage24h || 0) < 0)
    .sort((a, b) => (a.priceChangePercentage24h || 0) - (b.priceChangePercentage24h || 0))
    .slice(0, limit);
}

/**
 * Build a list of already shown symbol names to avoid duplicates
 * @param coins - Array of stablecoins already displayed
 * @returns Array of uppercase symbols
 */
export function getShownSymbols(coins: Stablecoin[]): string[] {
  return coins.map(c => c.symbol.toUpperCase());
}

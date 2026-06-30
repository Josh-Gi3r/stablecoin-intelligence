/**
 * Format large numbers with appropriate K/M/B suffix
 * @param value - The number to format
 * @param decimals - Number of decimal places (default: 2)
 * @returns Formatted string with suffix
 */
export function formatLargeNumber(value: number | null | undefined, decimals: number = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'Not available';
  }

  const absValue = Math.abs(value);

  if (absValue >= 1e9) {
    // Billions
    return `$${(value / 1e9).toFixed(decimals)}B`;
  } else if (absValue >= 1e6) {
    // Millions
    return `$${(value / 1e6).toFixed(decimals)}M`;
  } else if (absValue >= 1e3) {
    // Thousands
    return `$${(value / 1e3).toFixed(decimals)}K`;
  } else {
    // Less than 1000
    return `$${value.toFixed(decimals)}`;
  }
}

/**
 * Format currency with commas and dollar sign
 * @param value - The number to format
 * @param decimals - Number of decimal places (default: 2)
 * @returns Formatted currency string
 */
export function formatCurrency(value: number | null | undefined, decimals: number = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'Not available';
  }

  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * Format price with appropriate decimal places
 * @param value - The price to format
 * @returns Formatted price string
 */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'Not available';
  }

  // For very small numbers (< 0.01), show more decimals
  if (Math.abs(value) < 0.01) {
    return `$${value.toFixed(6)}`;
  }

  // For stablecoin prices around $1, show 4 decimals
  if (Math.abs(value - 1) < 0.1) {
    return `$${value.toFixed(4)}`;
  }

  // Default to 2 decimals
  return `$${value.toFixed(2)}`;
}

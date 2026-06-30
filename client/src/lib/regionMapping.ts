/**
 * Region Mapping Utility
 * 
 * Maps fiat currency codes to their corresponding geographic regions.
 * Used as fallback when CoinGecko API doesn't provide region data for stablecoins.
 */

export type Region = 'North America' | 'South America' | 'Europe' | 'Asia Pacific' | 'Africa';

/**
 * Currency code to region mapping
 * Based on ISO 4217 currency codes
 * 
 * REGION TAXONOMY:
 * - North America: USA, Canada, Mexico
 * - South America: Brazil, Argentina, Chile, Colombia, Peru, etc.
 * - Europe: EU, UK, Switzerland, Scandinavia, Eastern Europe, Russia, Turkey
 * - Asia Pacific: All of Asia (East, Southeast, South, Central, Middle East) + Oceania (Australia, NZ, Pacific Islands)
 * - Africa: All African countries
 */
const CURRENCY_REGION_MAP: Record<string, Region> = {
  // North America
  'USD': 'North America',
  'CAD': 'North America',
  'MXN': 'North America',
  
  // South America
  'BRL': 'South America',
  'ARS': 'South America',
  'CLP': 'South America',
  'COP': 'South America',
  'PEN': 'South America',
  'VES': 'South America',
  'UYU': 'South America',
  'BOB': 'South America',
  'PYG': 'South America',
  'GYD': 'South America',
  'SRD': 'South America',
  
  // Europe
  'EUR': 'Europe',
  'GBP': 'Europe',
  'CHF': 'Europe',
  'SEK': 'Europe',
  'NOK': 'Europe',
  'DKK': 'Europe',
  'PLN': 'Europe',
  'CZK': 'Europe',
  'HUF': 'Europe',
  'RON': 'Europe',
  'BGN': 'Europe',
  'HRK': 'Europe',
  'RUB': 'Europe',
  'TRY': 'Europe',
  'ISK': 'Europe',
  'ALL': 'Europe',
  'BAM': 'Europe',
  'MKD': 'Europe',
  'RSD': 'Europe',
  'UAH': 'Europe',
  'BYN': 'Europe',
  'MDL': 'Europe',
  
  // Asia Pacific - East Asia
  'CNY': 'Asia Pacific',
  'JPY': 'Asia Pacific',
  'KRW': 'Asia Pacific',
  'HKD': 'Asia Pacific',
  'TWD': 'Asia Pacific',
  'MOP': 'Asia Pacific',
  
  // Asia Pacific - Southeast Asia
  'SGD': 'Asia Pacific',
  'THB': 'Asia Pacific',
  'MYR': 'Asia Pacific',
  'IDR': 'Asia Pacific',
  'PHP': 'Asia Pacific',
  'VND': 'Asia Pacific',
  'MMK': 'Asia Pacific',
  'KHR': 'Asia Pacific',
  'LAK': 'Asia Pacific',
  'BND': 'Asia Pacific',
  
  // Asia Pacific - South Asia
  'INR': 'Asia Pacific',
  'PKR': 'Asia Pacific',
  'BDT': 'Asia Pacific',
  'LKR': 'Asia Pacific',
  'NPR': 'Asia Pacific',
  'AFN': 'Asia Pacific',
  'MVR': 'Asia Pacific',
  'BTN': 'Asia Pacific',
  
  // Asia Pacific - Central Asia
  'KGS': 'Asia Pacific', // Kyrgyz Som (Kyrgyzstan)
  'UZS': 'Asia Pacific', // Uzbekistani Som (Uzbekistan)
  'KZT': 'Asia Pacific', // Kazakhstani Tenge (Kazakhstan)
  'TMT': 'Asia Pacific', // Turkmenistan Manat (Turkmenistan)
  'TJS': 'Asia Pacific', // Tajikistani Somoni (Tajikistan)
  
  // Asia Pacific - Middle East
  'AED': 'Asia Pacific', // UAE Dirham (United Arab Emirates)
  'SAR': 'Asia Pacific', // Saudi Riyal (Saudi Arabia)
  'QAR': 'Asia Pacific', // Qatari Riyal (Qatar)
  'KWD': 'Asia Pacific', // Kuwaiti Dinar (Kuwait)
  'BHD': 'Asia Pacific', // Bahraini Dinar (Bahrain)
  'OMR': 'Asia Pacific', // Omani Rial (Oman)
  'JOD': 'Asia Pacific', // Jordanian Dinar (Jordan)
  'ILS': 'Asia Pacific', // Israeli Shekel (Israel)
  'LBP': 'Asia Pacific', // Lebanese Pound (Lebanon)
  'SYP': 'Asia Pacific', // Syrian Pound (Syria)
  'IQD': 'Asia Pacific', // Iraqi Dinar (Iraq)
  'IRR': 'Asia Pacific', // Iranian Rial (Iran)
  'YER': 'Asia Pacific', // Yemeni Rial (Yemen)
  
  // Asia Pacific - Oceania
  'AUD': 'Asia Pacific',
  'NZD': 'Asia Pacific',
  'FJD': 'Asia Pacific',
  'PGK': 'Asia Pacific',
  'WST': 'Asia Pacific',
  'TOP': 'Asia Pacific',
  'VUV': 'Asia Pacific',
  'SBD': 'Asia Pacific',
  
  // Africa
  'ZAR': 'Africa',
  'NGN': 'Africa',
  'KES': 'Africa',
  'EGP': 'Africa',
  'MAD': 'Africa',
  'TND': 'Africa',
  'GHS': 'Africa',
  'UGX': 'Africa',
  'TZS': 'Africa',
  'ETB': 'Africa',
  'XOF': 'Africa', // West African CFA franc
  'XAF': 'Africa', // Central African CFA franc
  'MUR': 'Africa',
  'BWP': 'Africa',
  'NAD': 'Africa',
  'ZMW': 'Africa',
  'MWK': 'Africa',
  'RWF': 'Africa',
  'BIF': 'Africa',
  'DJF': 'Africa',
  'ERN': 'Africa',
  'SOS': 'Africa',
  'SDG': 'Africa',
  'SSP': 'Africa',
  'LYD': 'Africa',
  'DZD': 'Africa',
  'AOA': 'Africa',
  'MZN': 'Africa',
  'SZL': 'Africa',
  'LSL': 'Africa',
  'GMD': 'Africa',
  'SLL': 'Africa',
  'LRD': 'Africa',
  'GNF': 'Africa',
  'CVE': 'Africa',
  'STN': 'Africa',
  'MRU': 'Africa',
};

/**
 * Get region for a given currency code
 * 
 * @param currencyCode - ISO 4217 currency code (e.g., 'USD', 'EUR', 'BRL', 'KGS')
 * @returns Region name or undefined if not found
 */
export function getCurrencyRegion(currencyCode: string): Region | undefined {
  if (!currencyCode) return undefined;
  
  // Normalize to uppercase
  const normalizedCode = currencyCode.toUpperCase();
  
  return CURRENCY_REGION_MAP[normalizedCode];
}

/**
 * Get region with fallback
 * 
 * @param existingRegion - Region from API (if available)
 * @param pegCurrency - Peg currency code for fallback lookup
 * @returns Region name or 'Unknown' if not found
 */
export function getRegionWithFallback(
  existingRegion: string | undefined | null,
  pegCurrency: string | undefined | null
): string {
  // If region exists and is not empty, use it
  if (existingRegion && existingRegion.trim() !== '') {
    return existingRegion;
  }
  
  // Otherwise, try to infer from peg currency
  if (pegCurrency) {
    const inferredRegion = getCurrencyRegion(pegCurrency);
    if (inferredRegion) {
      return inferredRegion;
    }
  }
  
  // Return empty string if no region can be determined
  return '';
}

/**
 * Get all supported regions
 */
export function getAllRegions(): Region[] {
  return ['North America', 'South America', 'Europe', 'Asia Pacific', 'Africa'];
}

/**
 * Check if a currency is supported
 */
export function isCurrencySupported(currencyCode: string): boolean {
  return currencyCode.toUpperCase() in CURRENCY_REGION_MAP;
}

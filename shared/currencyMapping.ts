/**
 * Currency to Country Mapping
 * Maps peg currencies to their corresponding countries/regions
 */

export const CURRENCY_TO_COUNTRY: Record<string, string> = {
  // Major currencies
  'USD': 'United States',
  'EUR': 'Eurozone',
  'GBP': 'United Kingdom',
  'JPY': 'Japan',
  'CNY': 'China',
  'CHF': 'Switzerland',
  'CAD': 'Canada',
  'AUD': 'Australia',
  'NZD': 'New Zealand',
  
  // Asian currencies
  'SGD': 'Singapore',
  'HKD': 'Hong Kong',
  'KRW': 'South Korea',
  'INR': 'India',
  'THB': 'Thailand',
  'MYR': 'Malaysia',
  'IDR': 'Indonesia',
  'PHP': 'Philippines',
  'VND': 'Vietnam',
  'TWD': 'Taiwan',
  
  // Middle East & Africa
  'AED': 'United Arab Emirates',
  'SAR': 'Saudi Arabia',
  'ZAR': 'South Africa',
  'EGP': 'Egypt',
  'NGN': 'Nigeria',
  
  // Latin America
  'BRL': 'Brazil',
  'MXN': 'Mexico',
  'ARS': 'Argentina',
  'CLP': 'Chile',
  'COP': 'Colombia',
  'PEN': 'Peru',
  
  // Europe (non-EUR)
  'SEK': 'Sweden',
  'NOK': 'Norway',
  'DKK': 'Denmark',
  'PLN': 'Poland',
  'CZK': 'Czech Republic',
  'HUF': 'Hungary',
  'RON': 'Romania',
  'RUB': 'Russia',
  'TRY': 'Turkey',
  
  // Central Asia
  'KGS': 'Kyrgyzstan',
  'UZS': 'Uzbekistan',
  'KZT': 'Kazakhstan',
  'TMT': 'Turkmenistan',
  'TJS': 'Tajikistan',
  
  // Middle East (additional)
  'QAR': 'Qatar',
  'KWD': 'Kuwait',
  'BHD': 'Bahrain',
  'OMR': 'Oman',
  'JOD': 'Jordan',
  'LBP': 'Lebanon',
  
  // Southeast Asia (additional)
  'MMK': 'Myanmar',
  'KHR': 'Cambodia',
  'LAK': 'Laos',
  'BND': 'Brunei',
  
  // South Asia (additional)
  'LKR': 'Sri Lanka',
  'NPR': 'Nepal',
  'AFN': 'Afghanistan',
  
  // Oceania (additional)
  'FJD': 'Fiji',
  
  // Africa (additional)
  'KES': 'Kenya',
  'GHS': 'Ghana',
  'UGX': 'Uganda',
  'TZS': 'Tanzania',
  'ETB': 'Ethiopia',
  
  // Others
  'ILS': 'Israel',
  'PKR': 'Pakistan',
  'BDT': 'Bangladesh',
};

/**
 * Get country name from peg currency code
 * @param pegCurrency - ISO 4217 currency code (e.g., "JPY", "SGD")
 * @returns Country name or null if not found
 */
export function getCountryFromCurrency(pegCurrency: string | undefined | null): string | null {
  if (!pegCurrency) return null;
  return CURRENCY_TO_COUNTRY[pegCurrency.toUpperCase()] || null;
}

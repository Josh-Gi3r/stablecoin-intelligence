/** Display metadata for peg currencies — powers the /currencies dissection. */
export interface CurrencyMeta {
  name: string;
  symbol: string;
  flag: string;
}

export const CURRENCY_META: Record<string, CurrencyMeta> = {
  USD: { name: 'US Dollar', symbol: '$', flag: '🇺🇸' },
  EUR: { name: 'Euro', symbol: '€', flag: '🇪🇺' },
  GBP: { name: 'British Pound', symbol: '£', flag: '🇬🇧' },
  JPY: { name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵' },
  CHF: { name: 'Swiss Franc', symbol: 'CHF', flag: '🇨🇭' },
  AUD: { name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺' },
  CAD: { name: 'Canadian Dollar', symbol: 'C$', flag: '🇨🇦' },
  CNY: { name: 'Chinese Yuan', symbol: '¥', flag: '🇨🇳' },
  CNH: { name: 'Offshore Yuan', symbol: '¥', flag: '🇨🇳' },
  HKD: { name: 'Hong Kong Dollar', symbol: 'HK$', flag: '🇭🇰' },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬' },
  BRL: { name: 'Brazilian Real', symbol: 'R$', flag: '🇧🇷' },
  TRY: { name: 'Turkish Lira', symbol: '₺', flag: '🇹🇷' },
  ZAR: { name: 'South African Rand', symbol: 'R', flag: '🇿🇦' },
  KRW: { name: 'South Korean Won', symbol: '₩', flag: '🇰🇷' },
  INR: { name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳' },
  MXN: { name: 'Mexican Peso', symbol: 'Mex$', flag: '🇲🇽' },
  NGN: { name: 'Nigerian Naira', symbol: '₦', flag: '🇳🇬' },
  IDR: { name: 'Indonesian Rupiah', symbol: 'Rp', flag: '🇮🇩' },
  RUB: { name: 'Russian Ruble', symbol: '₽', flag: '🇷🇺' },
  THB: { name: 'Thai Baht', symbol: '฿', flag: '🇹🇭' },
  PHP: { name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭' },
  VND: { name: 'Vietnamese Dong', symbol: '₫', flag: '🇻🇳' },
  AED: { name: 'UAE Dirham', symbol: 'AED', flag: '🇦🇪' },
  SAR: { name: 'Saudi Riyal', symbol: 'SAR', flag: '🇸🇦' },
  NZD: { name: 'New Zealand Dollar', symbol: 'NZ$', flag: '🇳🇿' },
  COP: { name: 'Colombian Peso', symbol: 'Col$', flag: '🇨🇴' },
  ARS: { name: 'Argentine Peso', symbol: 'Arg$', flag: '🇦🇷' },
  GHS: { name: 'Ghanaian Cedi', symbol: '₵', flag: '🇬🇭' },
  TWD: { name: 'Taiwan Dollar', symbol: 'NT$', flag: '🇹🇼' },
};

export function currencyMeta(code: string): CurrencyMeta {
  return (
    CURRENCY_META[(code || '').toUpperCase()] ?? { name: code || 'Unknown', symbol: code || '?', flag: '🏳️' }
  );
}

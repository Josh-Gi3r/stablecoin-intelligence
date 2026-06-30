const DEFILLAMA_API_URL = 'https://stablecoins.llama.fi';

export interface DefillamaStablecoin {
  id: string;
  name: string;
  symbol: string;
  gecko_id: string | null;
  pegType: string;
  pegMechanism: string;
  chains?: string[];
  // DefiLlama exposes a `price` field on the /stablecoins?includePrices=true
  // payload — added some time after the v1 spec we originally integrated
  // against. Used as the secondary price source when CoinGecko doesn't carry
  // a ticker, so we don't have to leave price NULL on the long-tail.
  // Also: priceSource explains where DefiLlama got it (cmc, coingecko, defillama).
  price?: number | null;
  priceSource?: string | null;
  circulating: {
    peggedUSD: number;
    peggedEUR?: number;
    peggedGBP?: number;
    peggedJPY?: number;
    peggedCHF?: number;
    peggedSGD?: number;
    [k: `pegged${string}`]: number | undefined;
  };
  // 24h-ago circulating supply per peg currency. Used by the issuance /
  // redemption flow (element #18) and by PHI's net-mcap-flow component.
  circulatingPrevDay?: {
    peggedUSD?: number;
    peggedEUR?: number;
    peggedGBP?: number;
    peggedJPY?: number;
    [k: `pegged${string}`]: number | undefined;
  };
  // 7-day-ago circulating supply (when available). Used for supply-momentum
  // scoring in Stablecoin F&G.
  circulatingPrevWeek?: {
    peggedUSD?: number;
    [k: `pegged${string}`]: number | undefined;
  };
  chainCirculating?: Record<string, { current?: { peggedUSD?: number } }>;
}

export interface DefillamaResponse {
  peggedAssets: DefillamaStablecoin[];
}

/**
 * Fetch all stablecoins from DeFiLlama API
 */
export async function fetchDefillamaStablecoins(): Promise<DefillamaStablecoin[]> {
  try {
    const response = await fetch(`${DEFILLAMA_API_URL}/stablecoins?includePrices=true`, {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    
    if (!response.ok) {
      throw new Error(`DeFiLlama API error: ${response.status}`);
    }
    
    // A 200 with an HTML body (Cloudflare interstitial) would make .json() throw
    // and abort the whole catalogue pipeline — degrade to empty instead.
    const data: DefillamaResponse = await response
      .json()
      .catch(() => ({ peggedAssets: [] }) as DefillamaResponse);
    const allAssets = data.peggedAssets || [];
    
    // Filter out non-stablecoins
    const excludedSymbols = new Set([
      'HBAR', 'MNT', 'AAVE', 'MATIC', 'ETH', 'BTC', 'SOL', 'ADA', 'DOT',
      'AVAX', 'ATOM', 'NEAR', 'FTM', 'ALGO', 'XLM', 'XRP', 'BNB', 'TRX',
      'LINK', 'UNI', 'SUSHI', 'CRV', 'BAL', 'COMP', 'MKR', 'SNX', 'YFI'
    ]);
    
    return allAssets.filter(asset => {
      if (!asset.pegMechanism || asset.pegMechanism === '') return false;
      if (excludedSymbols.has((asset.symbol ?? '').toUpperCase())) return false;
      if (!asset.pegType || asset.pegType === '') return false;
      return true;
    });
  } catch (error) {
    console.error('[DeFiLlama] Failed to fetch stablecoins:', error);
    throw new Error('Failed to fetch stablecoins from DeFiLlama');
  }
}

export type BackingType = 'fiat-backed' | 'crypto-backed' | 'algorithmic' | 'hybrid' | 'unknown';

/**
 * Map DeFiLlama backing mechanism to our enum
 */
export function mapBackingType(pegMechanism: string): BackingType {
  const mechanism = pegMechanism.toLowerCase();
  
  if (mechanism.includes('fiat')) return 'fiat-backed';
  if (mechanism.includes('crypto')) return 'crypto-backed';
  if (mechanism.includes('algorithmic') || mechanism.includes('algo')) return 'algorithmic';
  if (mechanism.includes('hybrid')) return 'hybrid';
  
  return 'unknown';
}

/**
 * Extract blockchain networks from chainCirculating data
 */
export function extractBlockchains(chainCirculating?: Record<string, { current?: { peggedUSD?: number } }>): string[] {
  if (!chainCirculating) return [];
  
  return Object.keys(chainCirculating).filter(chain => {
    const data = chainCirculating[chain];
    return data?.current?.peggedUSD && data.current.peggedUSD > 0;
  });
}

/**
 * Find DeFiLlama stablecoin by CoinGecko ID
 */
export function findByGeckoId(
  stablecoins: DefillamaStablecoin[],
  geckoId: string
): DefillamaStablecoin | undefined {
  return stablecoins.find(s => s.gecko_id === geckoId);
}

/**
 * Find DeFiLlama stablecoin by symbol
 */
export function findBySymbol(
  stablecoins: DefillamaStablecoin[],
  symbol: string
): DefillamaStablecoin | undefined {
  return stablecoins.find(s => (s.symbol ?? '').toUpperCase() === (symbol ?? '').toUpperCase());
}

/**
 * Map peg type to target currency
 */
export function mapPegTypeToCurrency(pegType: string): string {
  const pegLower = pegType.toLowerCase();
  
  if (pegLower.includes('usd')) return 'USD';
  if (pegLower.includes('eur')) return 'EUR';
  if (pegLower.includes('gbp')) return 'GBP';
  if (pegLower.includes('jpy')) return 'JPY';
  if (pegLower.includes('cny') || pegLower.includes('yuan')) return 'CNY';
  if (pegLower.includes('sgd')) return 'SGD';
  if (pegLower.includes('brl')) return 'BRL';
  if (pegLower.includes('try')) return 'TRY';
  if (pegLower.includes('krw')) return 'KRW';
  if (pegLower.includes('inr')) return 'INR';
  if (pegLower.includes('idr')) return 'IDR';
  if (pegLower.includes('mxn')) return 'MXN';
  if (pegLower.includes('cad')) return 'CAD';
  if (pegLower.includes('aud')) return 'AUD';
  if (pegLower.includes('nzd')) return 'NZD';
  if (pegLower.includes('chf')) return 'CHF';
  if (pegLower.includes('zar')) return 'ZAR';
  if (pegLower.includes('ngn')) return 'NGN';
  
  return 'USD'; // Default to USD
}

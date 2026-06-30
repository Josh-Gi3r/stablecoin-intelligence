const COINGECKO_API_BASE = process.env.COINGECKO_API_KEY
  ? 'https://pro-api.coingecko.com/api/v3'
  : 'https://api.coingecko.com/api/v3';

function getCGHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (process.env.COINGECKO_API_KEY) {
    headers['x-cg-pro-api-key'] = process.env.COINGECKO_API_KEY;
  }
  return headers;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface CoinGeckoMarketData {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  circulating_supply: number;
  total_supply: number | null;
  fully_diluted_valuation: number | null;
  max_supply: number | null;
  price_change_24h: number;
  price_change_percentage_24h: number;
  sparkline_in_7d?: { price: number[] } | null;
}

export interface CoinGeckoHistoricalData {
  prices: [number, number][];
  market_caps: [number, number][];
  total_volumes: [number, number][];
}

export type CoinGeckoCoinDetail = {
  id: string;
  symbol: string;
  name: string;
  description?: {
    en?: string;
  };
  links?: {
    homepage?: string[];
    blockchain_site?: string[];
    official_forum_url?: string[];
    chat_url?: string[];
    announcement_url?: string[];
    repos_url?: {
      github?: string[];
      bitbucket?: string[];
    };
    twitter_screen_name?: string;
    telegram_channel_identifier?: string;
    whitepaper?: string;
  };
  image?: {
    thumb?: string;
    small?: string;
    large?: string;
  };
  // For tokenized assets, CoinGecko returns a mapping of platform => contract address.
  platforms?: Record<string, string>;

  // More detailed platform info (contract_address + decimals, etc.)
  detail_platforms?: Record<
    string,
    {
      decimal_place?: number;
      contract_address?: string;
      geckoterminal_url?: string;
    }
  >;
};

function normalizeUrl(url: string | undefined | null): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  return trimmed;
}

/**
 * Fetch CoinGecko coin detail (metadata) for a single coin id.
 * Uses a slim query to reduce payload and includes retries/backoff.
 */
export async function fetchCoinGeckoCoinDetail(coinId: string): Promise<CoinGeckoCoinDetail> {
  const id = (coinId || '').trim();
  if (!id) {
    throw new Error('Missing CoinGecko coin id');
  }

  const url = `${COINGECKO_API_BASE}/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`;

  const maxRetries = 2;
  let attempt = 0;

  while (true) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': `Stablecoin Intelligence/1.0 (${Math.random().toString(36).substring(7)})`
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const status = response.status;

        if ((status === 429 || status >= 500) && attempt < maxRetries) {
          const retryAfterHeader = response.headers.get('retry-after');
          const retryAfterMs = retryAfterHeader
            ? Math.max(0, parseInt(retryAfterHeader, 10) * 1000)
            : 0;

          // If strict 429, don't spam retry. Just bias to a longer wait.
          const baseBackoff = status === 429 ? 60000 : 1000;
          const backoffMs = Math.min(60000, baseBackoff * Math.pow(2, attempt));
          const jitterMs = Math.floor(Math.random() * 1000);
          const waitMs = Math.max(retryAfterMs, backoffMs + jitterMs);

          console.warn(`[CoinGecko] Coin detail failed (${status}). Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`);
          attempt++;
          await sleep(waitMs);
          continue;
        }

        if (status === 429) {
          console.warn(`[CoinGecko] Rate limited for ${coinId}. Returning empty detail.`);
          return { id: coinId, symbol: '?', name: 'Unknown' } as CoinGeckoCoinDetail;
        }

        throw new Error(`CoinGecko API error: ${status}`);
      }

      const data = (await response.json()) as CoinGeckoCoinDetail;
      if (data?.links?.whitepaper !== undefined) {
        data.links.whitepaper = normalizeUrl(data.links.whitepaper) ?? undefined;
      }
      return data;
    } catch (err) {
      if (attempt < maxRetries) {
        const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt));
        const jitterMs = Math.floor(Math.random() * 250);
        const waitMs = backoffMs + jitterMs;
        console.warn(`[CoinGecko] Coin detail network/parse error. Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`);
        attempt++;
        await sleep(waitMs);
        continue;
      }
      throw err;
    }
  }
}

/**
 * Curated mapping of stablecoins to their CoinGecko IDs
 */
export const STABLECOIN_COINGECKO_MAP: Record<string, string> = {
  // Major USD stablecoins
  'USDT': 'tether',
  'USDC': 'usd-coin',
  'DAI': 'dai',
  'BUSD': 'binance-usd',
  'TUSD': 'true-usd',
  'USDP': 'paxos-standard',
  'GUSD': 'gemini-dollar',
  'USDD': 'usdd',
  'FRAX': 'frax',
  'LUSD': 'liquity-usd',
  'SUSD': 'nusd',
  'ALUSD': 'alchemix-usd',
  'MIM': 'magic-internet-money',
  'DOLA': 'dola-usd',
  'PYUSD': 'paypal-usd',
  'FDUSD': 'first-digital-usd',
  'USDS': 'sperax-usd',

  // Euro stablecoins
  'EURS': 'stasis-euro',
  'EURC': 'euro-coin',
  'EURT': 'tether-eurt',
  'AGEUR': 'ageur',

  // GBP stablecoins
  'GBPT': 'poundtoken',

  // Other fiat stablecoins
  'XSGD': 'xsgd',
  'BIDR': 'binance-idr',
  'BRLA': 'brla',
  'TRYB': 'bilira',
  'JPYC': 'jpy-coin',
  'CADC': 'cad-coin',
  'XIDR': 'straitsx-indonesia-rupiah',
  'CNHT': 'cny-tether',
  'MXNT': 'mexican-peso-tether',
  'NZDS': 'nzd-stablecoin',
  'BRZ': 'brz',
  'GYEN': 'gyen',
  'IDRT': 'rupiah-token',

  // Latin American stablecoins
  'CREAL': 'celo-real',
  'CUSD': 'celo-dollar',
  'CEUR': 'celo-euro',

  // African stablecoins
  'NGNT': 'ngn-terra',
  'ZARP': 'rand-stablecoin',
};

/**
 * Fetch market data for multiple coins from CoinGecko
 */
export async function fetchCoinGeckoMarketData(
  coinIds: string[],
  vsCurrency: string = 'usd'
): Promise<CoinGeckoMarketData[]> {
  try {
    const uniqueIds = [...new Set(coinIds)].filter(Boolean);
    if (uniqueIds.length === 0) return [];

    // CoinGecko markets endpoint supports up to 250 ids per request.
    const batchSize = 250;
    const results: CoinGeckoMarketData[] = [];

    for (let i = 0; i < uniqueIds.length; i += batchSize) {
      const batch = uniqueIds.slice(i, i + batchSize);
      const idsParam = batch.join(',');
      const url = `${COINGECKO_API_BASE}/coins/markets?vs_currency=${vsCurrency}&ids=${idsParam}&order=market_cap_desc&per_page=${batch.length}&page=1&sparkline=false&price_change_percentage=24h`;

      const maxRetries = 5;
      let attempt = 0;

      while (true) {
        try {
          const response = await fetch(url, {
            headers: getCGHeaders(),
            signal: AbortSignal.timeout(10000),
          });

          if (!response.ok) {
            const status = response.status;
            const retryAfterHeader = response.headers.get('retry-after');

            if ((status === 429 || status >= 500) && attempt < maxRetries) {
              const retryAfterMs = retryAfterHeader
                ? Math.max(0, parseInt(retryAfterHeader, 10) * 1000)
                : 0;
              const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt));
              const jitterMs = Math.floor(Math.random() * 250);
              const waitMs = Math.max(retryAfterMs, backoffMs + jitterMs);

              console.warn(`[CoinGecko] Request failed (${status}). Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`);
              attempt++;
              await sleep(waitMs);
              continue;
            }

            throw new Error(`CoinGecko API error: ${status}`);
          }

          const data = await response.json();
          if (!Array.isArray(data)) {
            throw new Error('CoinGecko returned a non-array body (rate-limit/error object)');
          }
          results.push(...(data as CoinGeckoMarketData[]));
          break;
        } catch (err) {
          if (attempt < maxRetries) {
            const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt));
            const jitterMs = Math.floor(Math.random() * 250);
            const waitMs = backoffMs + jitterMs;
            console.warn(`[CoinGecko] Network/parse error. Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`);
            attempt++;
            await sleep(waitMs);
            continue;
          }
          throw err;
        }
      }

      // Rate limiting best practice: small delay between batches.
      if (i + batchSize < uniqueIds.length) {
        await sleep(2000);
      }
    }

    return results;
  } catch (error) {
    console.error('[CoinGecko] Error fetching market data:', error);
    throw new Error('Failed to fetch market data from CoinGecko');
  }
}

/**
 * Fetch historical market data for a coin
 */
export async function fetchCoinGeckoHistoricalData(
  coinId: string,
  days: number = 7,
  vsCurrency: string = 'usd'
): Promise<CoinGeckoHistoricalData> {
  const url = `${COINGECKO_API_BASE}/coins/${coinId}/market_chart?vs_currency=${vsCurrency}&days=${days}`;

  const maxRetries = 2;
  let attempt = 0;

  while (true) {
    try {
      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': `Stablecoin Intelligence/1.0`
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const status = response.status;
        
        if (status === 429 && attempt < maxRetries) {
          const retryAfterHeader = response.headers.get('retry-after');
          const retryAfterMs = retryAfterHeader 
            ? parseInt(retryAfterHeader, 10) * 1000 
            : 2000;
          
          // Exponential backoff + jitter
          const backoffMs = Math.min(10000, 1000 * Math.pow(2, attempt)); 
          const waitMs = Math.max(retryAfterMs, backoffMs);

          console.warn(`[CoinGecko] History rate limit (429) for ${coinId}. Retrying in ${waitMs}ms...`);
          await sleep(waitMs);
          attempt++;
          continue;
        }

        // If we fail with 429 and ran out of retries, or other error, return empty data
        // to avoid crashing the UI or showing 500 errors.
        if (status === 429) {
           console.warn(`[CoinGecko] History rate limit exhausted for ${coinId}. Returning empty data.`);
           return { prices: [], market_caps: [], total_volumes: [] };
        }

        throw new Error(`CoinGecko API error: ${status}`);
      }

      return response.json();
    } catch (error) {
      if (attempt < maxRetries) {
        const waitMs = 1000 * Math.pow(2, attempt);
        console.warn(`[CoinGecko] History fetch caught error. Retrying in ${waitMs}ms...`);
        await sleep(waitMs);
        attempt++;
        continue;
      }
      
      console.error(`[CoinGecko] Error fetching historical data for ${coinId}:`, error);
      // Return empty structure on failure so UI doesn't break
      return { prices: [], market_caps: [], total_volumes: [] };
    }
  }
}

/**
 * Get all stablecoin market data (using curated whitelist)
 */
export async function fetchAllStablecoinMarketData(): Promise<CoinGeckoMarketData[]> {
  const coinIds = Object.values(STABLECOIN_COINGECKO_MAP);
  return fetchCoinGeckoMarketData(coinIds);
}

/**
 * Get CoinGecko ID for a ticker symbol
 */
export function getCoinGeckoId(ticker: string): string | undefined {
  return STABLECOIN_COINGECKO_MAP[ticker.toUpperCase()];
}

/**
 * Get ticker from CoinGecko ID
 */
export function getTickerFromCoinGeckoId(coinGeckoId: string): string | undefined {
  return Object.keys(STABLECOIN_COINGECKO_MAP).find(
    key => STABLECOIN_COINGECKO_MAP[key] === coinGeckoId
  );
}

/**
 * Fetch the FULL stablecoin catalogue from CoinGecko via the public
 * /coins/markets endpoint filtered by category=stablecoins. Paginates 250 at a
 * time until the page returns fewer than 250 rows.
 *
 * Works against either the keyless public API (https://api.coingecko.com) or
 * pro-api when COINGECKO_API_KEY is set. The keyless tier has IP-based rate
 * limits; we pace requests with a 2s gap between pages, which is comfortably
 * within the free-tier ceiling for a sync that runs every 15 min.
 *
 * Returned coins include sparkline_in_7d.price (7-day price points) so the
 * sync can persist sparklines into the publicStablecoins.sparkline column
 * without a per-coin /market_chart fan-out.
 */
export async function fetchCoinGeckoStablecoinCatalogue(
  vsCurrency: string = 'usd',
): Promise<CoinGeckoMarketData[]> {
  const perPage = 250;
  const results: CoinGeckoMarketData[] = [];
  let page = 1;

  while (true) {
    const url =
      `${COINGECKO_API_BASE}/coins/markets` +
      `?vs_currency=${vsCurrency}` +
      `&category=stablecoins` +
      `&order=market_cap_desc` +
      `&per_page=${perPage}` +
      `&page=${page}` +
      `&sparkline=true` +
      `&price_change_percentage=24h`;

    const maxRetries = 5;
    let attempt = 0;
    let data: CoinGeckoMarketData[] | null = null;

    while (true) {
      try {
        const response = await fetch(url, {
          headers: getCGHeaders(),
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          const status = response.status;
          if ((status === 429 || status >= 500) && attempt < maxRetries) {
            const retryAfterHeader = response.headers.get('retry-after');
            const retryAfterMs = retryAfterHeader
              ? Math.max(0, parseInt(retryAfterHeader, 10) * 1000)
              : 0;
            // Keyless tier 429s are common — bias to a longer wait on those.
            const baseBackoff = status === 429 ? 5000 : 1000;
            const backoffMs = Math.min(60000, baseBackoff * Math.pow(2, attempt));
            const jitterMs = Math.floor(Math.random() * 500);
            const waitMs = Math.max(retryAfterMs, backoffMs + jitterMs);
            console.warn(
              `[CoinGecko] Catalogue page ${page} returned ${status}. ` +
              `Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`,
            );
            attempt++;
            await sleep(waitMs);
            continue;
          }
          throw new Error(`CoinGecko catalogue page ${page} returned ${status}`);
        }

        data = (await response.json()) as CoinGeckoMarketData[];
        break;
      } catch (err) {
        if (attempt < maxRetries) {
          const backoffMs = Math.min(30000, 1000 * Math.pow(2, attempt));
          const jitterMs = Math.floor(Math.random() * 500);
          const waitMs = backoffMs + jitterMs;
          console.warn(
            `[CoinGecko] Catalogue page ${page} network error. ` +
            `Retrying in ${waitMs}ms (attempt ${attempt + 1}/${maxRetries}): ` +
            `${(err as Error).message}`,
          );
          attempt++;
          await sleep(waitMs);
          continue;
        }
        throw err;
      }
    }

    if (!Array.isArray(data) || data.length === 0) break;
    results.push(...data);

    if (data.length < perPage) break;
    page++;

    // Pace between pages — keyless tier has shared IP rate limits.
    await sleep(2000);
  }

  console.log(`[CoinGecko] Fetched ${results.length} stablecoins from catalogue`);
  return results;
}

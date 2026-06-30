/**
 * In-memory cache system with TTL for database query results
 * Provides graceful degradation when Railway database is unreachable
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

class QueryCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private defaultTTL = 300000; // 5 minutes default

  /**
   * Get cached data if available and not expired
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const now = Date.now();
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set cache entry with optional custom TTL
   */
  set<T>(key: string, data: T, ttl?: number): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.defaultTTL,
    });
  }

  /**
   * Get stale cache entry regardless of TTL
   */
  getStale<T>(key: string): CacheEntry<T> | null {
    return (this.cache.get(key) as CacheEntry<T>) || null;
  }

  /**
   * Clear specific cache entry
   */
  delete(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  stats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }
}

export const queryCache = new QueryCache();

/**
 * Execute query with cache-first strategy
 * Falls back to cached data if database is unreachable
 */
export async function cachedQuery<T>(
  cacheKey: string,
  queryFn: () => Promise<T>,
  options: {
    ttl?: number;
    fallbackData?: T;
    skipCache?: boolean;
  } = {}
): Promise<T> {
  const { ttl, fallbackData, skipCache = false } = options;

  // Try cache first (unless skipCache is true)
  if (!skipCache) {
    const cached = queryCache.get<T>(cacheKey);
    if (cached !== null) {
      console.log(`[Cache] HIT: ${cacheKey}`);
      return cached;
    }
  }

  // Try database query
  try {
    console.log(`[Cache] MISS: ${cacheKey}, querying database...`);
    const data = await queryFn();
    queryCache.set(cacheKey, data, ttl);
    return data;
  } catch (error: any) {
    const isConnectionError =
      error?.code === 'P1001' || // Can't reach database server
      error?.code === 'P1002' || // Database server timeout
      error?.message?.includes("Can't reach database") ||
      error?.message?.includes("timeout");

    if (isConnectionError) {
      console.warn(`[Cache] Database unreachable for ${cacheKey}, checking stale cache...`);
      
      // Try to return stale cache data (ignore TTL)
      const staleCache = queryCache.getStale(cacheKey);
      if (staleCache) {
        console.log(`[Cache] Returning STALE data for ${cacheKey}`);
        return staleCache.data as T;
      }

      // Return fallback data if provided
      if (fallbackData !== undefined) {
        console.log(`[Cache] Returning FALLBACK data for ${cacheKey}`);
        return fallbackData;
      }
    }

    // Re-throw error if not a connection error or no fallback available
    throw error;
  }
}

// Export cache instance for direct access
export { QueryCache };

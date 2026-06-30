/**
 * Safety-score service — turns the canonical catalogue into per-coin Safety
 * Scores using the pure engine in shared/safety-score.ts.
 *
 * Reserves live on publicStablecoins.reserves (only ~13 issuers publish them),
 * so we batch-read ALL snapshots in one query and look them up by ticker rather
 * than doing N round-trips. Everything else comes straight off the merged
 * StablecoinLiveData row the directory already computes.
 */
import { isNotNull } from 'drizzle-orm';
import { getDb } from '../db';
import { publicStablecoins } from '../../drizzle/schema';
import type { ReserveSnapshot } from '../../shared/reserves';
import { computeSafetyScore, type SafetyScore, type SafetyGrade } from '../../shared/safety-score';
import type { StablecoinLiveData } from '../routers/stablecoins';

export interface ScoredCoin {
  ticker: string;
  name: string;
  imageUrl: string;
  marketCap: number;
  safety: SafetyScore;
}

/** One query → every published reserve snapshot, keyed by UPPERCASE ticker. */
export async function loadReservesMap(): Promise<Map<string, ReserveSnapshot>> {
  const map = new Map<string, ReserveSnapshot>();
  const db = getDb();
  if (!db) return map;
  const rows = await db
    .select({ ticker: publicStablecoins.ticker, reserves: publicStablecoins.reserves })
    .from(publicStablecoins)
    .where(isNotNull(publicStablecoins.reserves));
  for (const r of rows) {
    if (!r.reserves) continue;
    try {
      map.set((r.ticker || '').toUpperCase(), JSON.parse(r.reserves) as ReserveSnapshot);
    } catch {
      /* skip a malformed snapshot rather than fail the whole score */
    }
  }
  return map;
}

/** Map one merged catalogue row → a Safety Score. Pure given the reserves arg. */
export function scoreLiveCoin(coin: StablecoinLiveData, reserves?: ReserveSnapshot | null): SafetyScore {
  // pegDeviation on the row is vestigial (hardcoded 0). Derive it from price for
  // USD-pegged coins; leave it null for other pegs so the engine marks the peg
  // "not scored" instead of pretending it's perfect.
  //
  // ASYMMETRIC on purpose: a stablecoin de-pegs DOWNWARD (it loses backing and
  // trades below its $1 redemption value). Sustained price ABOVE $1 is not a
  // safety risk — it's yield accrual (USYC, USDY, USDM trade ~$1.08 by design)
  // or a demand premium. So only the below-peg gap counts; above-peg = 0.
  //
  // PLAUSIBILITY BAND [0.5, 2]: a coin tagged USD but trading wildly off $1 is
  // almost always MIS-TAGGED (e.g. A7A5 is RUB-pegged ≈ $0.013 but catalogued as
  // USD) or bad data — NOT a 98%-collapsed stablecoin. Outside the band we leave
  // peg "not scored" rather than fabricate a catastrophic de-peg that wrongly
  // tanks the grade. A genuinely dead USD coin gets caught by `status` instead.
  const pegDeviationPct =
    coin.targetCurrency === 'USD' && coin.price >= 0.5 && coin.price <= 2
      ? Math.max(0, 1 - coin.price) * 100
      : null;
  return computeSafetyScore({
    ticker: coin.ticker,
    status: coin.status,
    marketCap: coin.marketCap,
    volume24h: coin.volume24h,
    pegDeviationPct,
    backingType: coin.backingType,
    chainCount: coin.blockchain?.length ?? 0,
    createdAt: coin.createdAt ?? null,
    regulatoryStatus: coin.regulatoryStatus,
    reserves: reserves ?? null,
  });
}

export interface SafetyLeaderboard {
  topRated: ScoredCoin[];
  watch: ScoredCoin[];
  distribution: Record<'A' | 'B' | 'C' | 'D' | 'UNRATED', number>;
  rated: number;
  total: number;
  updatedAt: string;
}

/**
 * Score the whole catalogue and split into the homepage shape: the strongest
 * coins, plus a "watch" list of NOTABLE (mcap-meaningful) coins scoring poorly —
 * the contrast that makes the score feel real.
 */
/** Score the whole catalogue (one shared reserves query). */
export async function scoreCatalogue(catalogue: StablecoinLiveData[]): Promise<ScoredCoin[]> {
  const reservesMap = await loadReservesMap();
  return catalogue.map((coin) => ({
    ticker: coin.ticker,
    name: coin.name,
    imageUrl: coin.imageUrl,
    marketCap: coin.marketCap,
    safety: scoreLiveCoin(coin, reservesMap.get(coin.ticker.toUpperCase())),
  }));
}

function gradeDistribution(scored: ScoredCoin[]): SafetyLeaderboard['distribution'] {
  const d = { A: 0, B: 0, C: 0, D: 0, UNRATED: 0 } as SafetyLeaderboard['distribution'];
  for (const s of scored) d[s.safety.grade] += 1;
  return d;
}

export async function buildSafetyLeaderboard(catalogue: StablecoinLiveData[]): Promise<SafetyLeaderboard> {
  const scored = await scoreCatalogue(catalogue);
  const distribution = gradeDistribution(scored);
  const rated = scored.filter((s) => s.safety.overall != null);
  const topRated = [...rated]
    .sort((a, b) => (b.safety.overall as number) - (a.safety.overall as number) || b.marketCap - a.marketCap)
    .slice(0, 6);
  // Watch = real coins (>$50M so it's not obscure dust) graded C/D, worst first.
  const WATCH_MIN_MCAP = 50_000_000;
  const watch = rated
    .filter((s) => (s.safety.grade === 'C' || s.safety.grade === 'D') && s.marketCap >= WATCH_MIN_MCAP)
    .sort((a, b) => (a.safety.overall as number) - (b.safety.overall as number))
    .slice(0, 4);

  return { topRated, watch, distribution, rated: rated.length, total: scored.length, updatedAt: new Date().toISOString() };
}

/** Light per-coin row for the full /safety leaderboard page. */
export interface RankedSafetyCoin {
  ticker: string;
  name: string;
  imageUrl: string;
  marketCap: number;
  overall: number | null;
  grade: SafetyGrade;
  topFlag: string | null;
}

export interface SafetyRanked {
  coins: RankedSafetyCoin[];
  distribution: SafetyLeaderboard['distribution'];
  rated: number;
  total: number;
  updatedAt: string;
}

/** Every rated coin, strongest-first — powers the /safety page. */
export async function buildSafetyRanked(catalogue: StablecoinLiveData[]): Promise<SafetyRanked> {
  const scored = await scoreCatalogue(catalogue);
  const distribution = gradeDistribution(scored);
  const rated = scored.filter((s) => s.safety.overall != null);
  const coins: RankedSafetyCoin[] = [...rated]
    .sort((a, b) => (b.safety.overall as number) - (a.safety.overall as number) || b.marketCap - a.marketCap)
    .map((s) => ({
      ticker: s.ticker,
      name: s.name,
      imageUrl: s.imageUrl,
      marketCap: s.marketCap,
      overall: s.safety.overall,
      grade: s.safety.grade,
      topFlag: s.safety.flags[0] ?? null,
    }));
  return { coins, distribution, rated: rated.length, total: scored.length, updatedAt: new Date().toISOString() };
}

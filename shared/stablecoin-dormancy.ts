/**
 * Dormancy rule (per user direction): a coin that still has a market cap but
 * has shown no real 24h volume for 30+ days is "dormant" — kept in the DB and
 * reachable, but hidden from the directory by default behind a toggle, so the
 * live list and headline count reflect coins people actually use.
 *
 * NOT a hard retirement (that's live=0). Dormant rows stay live=1; they are
 * filtered at the read layer unless the caller asks to include them.
 *
 * Honest clock: we don't have historical volume, so the 30-day window starts
 * at the last qualifying volume (`lastVolumeAt`) or, if we've never recorded
 * one, at the row's `createdAt`. The dormant set therefore fills in correctly
 * over time rather than pretending to know the past.
 */

// 24h volume at/above this (USD) counts as "active" and stamps lastVolumeAt.
export const DORMANCY_VOLUME_FLOOR_USD = 10_000;
// Only coins that still have meaningful market cap can be "dormant" (a coin
// with no mcap AND no volume is just dead — handled elsewhere).
export const DORMANCY_MIN_MARKET_CAP_USD = 1_000_000;
// No qualifying volume for this long ⇒ dormant.
export const DORMANCY_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDormant(input: {
  marketCap: number | null | undefined;
  volume24h: number | null | undefined;
  lastVolumeAt: Date | string | null | undefined;
  createdAt: Date | string | null | undefined;
  now?: number;
}): boolean {
  const mcap = Number(input.marketCap) || 0;
  const vol = Number(input.volume24h) || 0;
  if (mcap < DORMANCY_MIN_MARKET_CAP_USD) return false;
  if (vol >= DORMANCY_VOLUME_FLOOR_USD) return false;

  const now = input.now ?? Date.now();
  const clockSrc = input.lastVolumeAt ?? input.createdAt;
  if (!clockSrc) return false; // unknown clock start — don't guess
  const clock = new Date(clockSrc).getTime();
  if (!Number.isFinite(clock)) return false;
  return now - clock > DORMANCY_DAYS * DAY_MS;
}

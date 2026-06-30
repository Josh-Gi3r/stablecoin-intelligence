/**
 * Unit tests for the stablecoin status taxonomy — the rules that drive every
 * directory badge, the default sort order, and the headline counts.
 *
 * Precedence (deriveStatus): deprecated > institutional > rwa-otc > new-launch
 * > dormant > low-cap > low-volume > active. The curated-set statuses must win
 * over the numeric rules (e.g. an RWA/OTC issuer with zero DEX volume must NOT
 * be downgraded to dormant — that's the whole reason the set exists).
 *
 * Pure functions, fixed clock (now passed in) → fully deterministic, no DB.
 */
import { describe, it, expect } from "vitest";
import {
  deriveStatus,
  DEPRECATED_TICKERS,
  INSTITUTIONAL_TICKERS,
  RWA_OTC_TICKERS,
  LOW_CAP_MCAP_USD,
  NEW_LAUNCH_MAX_MCAP_USD,
} from "@shared/stablecoin-status";
import {
  isDormant,
  DORMANCY_VOLUME_FLOOR_USD,
  DORMANCY_DAYS,
} from "@shared/stablecoin-dormancy";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_900_000_000_000; // fixed clock so the 14d/30d windows are deterministic
const daysAgo = (n: number) => new Date(NOW - n * DAY).toISOString();

// A ticker guaranteed NOT to be in any curated set, so the numeric rules apply.
const PLAIN = "ZZZTESTUSD";

describe("isDormant", () => {
  it("is false below the dormancy market-cap floor (too small — that's low-cap, not dormant)", () => {
    expect(isDormant({ marketCap: 500_000, volume24h: 0, lastVolumeAt: daysAgo(90), createdAt: daysAgo(120), now: NOW })).toBe(false);
  });
  it("is false when 24h volume is at or above the floor", () => {
    expect(isDormant({ marketCap: 5_000_000, volume24h: DORMANCY_VOLUME_FLOOR_USD, lastVolumeAt: daysAgo(90), createdAt: daysAgo(120), now: NOW })).toBe(false);
  });
  it("is false when there is no clock source to measure staleness", () => {
    expect(isDormant({ marketCap: 5_000_000, volume24h: 0, lastVolumeAt: null, createdAt: null, now: NOW })).toBe(false);
  });
  it("is true for a big-cap coin with no volume that has gone stale past the window", () => {
    expect(isDormant({ marketCap: 5_000_000, volume24h: 100, lastVolumeAt: daysAgo(DORMANCY_DAYS + 5), createdAt: daysAgo(200), now: NOW })).toBe(true);
  });
  it("is false when staleness is still within the window", () => {
    expect(isDormant({ marketCap: 5_000_000, volume24h: 0, lastVolumeAt: daysAgo(DORMANCY_DAYS - 5), createdAt: daysAgo(200), now: NOW })).toBe(false);
  });
  it("falls back to createdAt when lastVolumeAt is missing", () => {
    expect(isDormant({ marketCap: 5_000_000, volume24h: 0, lastVolumeAt: null, createdAt: daysAgo(DORMANCY_DAYS + 5), now: NOW })).toBe(true);
  });
});

describe("deriveStatus", () => {
  const base = { volume24h: 1_000_000, lastVolumeAt: daysAgo(0), createdAt: daysAgo(365), now: NOW };

  it("returns active for a healthy, established coin", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: 5_000_000, ...base })).toBe("active");
  });

  it("returns low-cap just below the low-cap threshold", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: LOW_CAP_MCAP_USD - 1, ...base })).toBe("low-cap");
  });

  it("returns low-volume for a big coin with thin but recent volume", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: 5_000_000, volume24h: DORMANCY_VOLUME_FLOOR_USD - 1, lastVolumeAt: daysAgo(0), createdAt: daysAgo(365), now: NOW })).toBe("low-volume");
  });

  it("returns dormant for a big coin with no volume that has gone stale", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: 5_000_000, volume24h: 0, lastVolumeAt: daysAgo(DORMANCY_DAYS + 5), createdAt: daysAgo(365), now: NOW })).toBe("dormant");
  });

  it("returns new-launch within the grace window (overrides dormant/low-volume)", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: 1_000_000, volume24h: 0, lastVolumeAt: null, createdAt: daysAgo(5), now: NOW })).toBe("new-launch");
  });

  it("does NOT treat a late-discovered large coin as new-launch", () => {
    expect(deriveStatus({ ticker: PLAIN, marketCap: NEW_LAUNCH_MAX_MCAP_USD + 1, volume24h: 1_000_000, lastVolumeAt: daysAgo(0), createdAt: daysAgo(5), now: NOW })).toBe("active");
  });

  it("curated sets win over the numeric rules", () => {
    const dep = [...DEPRECATED_TICKERS][0];
    const inst = [...INSTITUTIONAL_TICKERS][0];
    const rwa = [...RWA_OTC_TICKERS][0];
    if (dep) expect(deriveStatus({ ticker: dep, marketCap: 5_000_000, ...base })).toBe("deprecated");
    if (inst) expect(deriveStatus({ ticker: inst, marketCap: 5_000_000, ...base })).toBe("institutional");
    // RWA/OTC with zero volume must stay 'rwa-otc', not get downgraded to dormant.
    if (rwa) expect(deriveStatus({ ticker: rwa, marketCap: 5_000_000, volume24h: 0, lastVolumeAt: daysAgo(365), createdAt: daysAgo(365), now: NOW })).toBe("rwa-otc");
  });

  it("matches curated tickers case-insensitively", () => {
    const dep = [...DEPRECATED_TICKERS][0];
    if (dep) expect(deriveStatus({ ticker: dep.toLowerCase(), marketCap: 5_000_000, ...base })).toBe("deprecated");
  });
});

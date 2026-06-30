import { describe, it, expect } from "vitest";
import { toIsoSafe, toIsoSafeOrNull } from "./safe-date";

describe("toIsoSafe", () => {
  it("formats valid date / timestamp / string / Date inputs", () => {
    expect(toIsoSafe("2026-01-02T03:04:05.000Z")).toBe("2026-01-02T03:04:05.000Z");
    expect(toIsoSafe(1_700_000_000_000)).toBe(new Date(1_700_000_000_000).toISOString());
    expect(toIsoSafe(new Date("2026-06-01"))).toBe(new Date("2026-06-01").toISOString());
  });

  it("never throws — returns a valid ISO string for any garbage input", () => {
    for (const bad of ["not-a-date", "", null, undefined, NaN, "Invalid Date", {}, [], "0x1"]) {
      const out = toIsoSafe(bad as unknown);
      expect(typeof out).toBe("string");
      // The whole point: the result is itself a re-parseable, valid ISO string.
      expect(Number.isNaN(new Date(out).getTime())).toBe(false);
    }
  });
});

describe("toIsoSafeOrNull", () => {
  it("formats valid inputs to ISO", () => {
    expect(toIsoSafeOrNull("2026-01-02T03:04:05.000Z")).toBe("2026-01-02T03:04:05.000Z");
    expect(toIsoSafeOrNull(new Date("2026-06-01"))).toBe(new Date("2026-06-01").toISOString());
    expect(toIsoSafeOrNull(1_700_000_000_000)).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("returns undefined (never throws) for missing/invalid input", () => {
    // These are the exact values that, via a raw new Date(x).toISOString(),
    // would throw RangeError and 500 the whole sitemap / OG-tag inject.
    for (const bad of [null, undefined, "", "not-a-date", "Invalid Date", NaN, {}, []]) {
      expect(toIsoSafeOrNull(bad as unknown)).toBeUndefined();
    }
  });
});

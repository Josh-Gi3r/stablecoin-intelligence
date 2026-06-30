import { describe, it, expect } from "vitest";
import { classifyYield, isNativeYieldBearing } from "./yield-classify";

describe("classifyYield", () => {
  it("native T-bill yield → low-risk, hold-to-earn", () => {
    const c = classifyYield({ native: true, defiApy: 0, poolCount: 0 });
    expect(c.tier).toBe("tbill");
    expect(c.risk).toBe("low");
    expect(c.mode).toBe("hold");
  });
  it("modest APY with depth → sustainable", () => {
    expect(classifyYield({ native: false, defiApy: 5, poolCount: 20 }).tier).toBe("sustainable");
  });
  it("above lending rates → elevated", () => {
    expect(classifyYield({ native: false, defiApy: 12, poolCount: 5 }).tier).toBe("elevated");
  });
  it("very high APY OR a single thin pool → high-risk", () => {
    expect(classifyYield({ native: false, defiApy: 25, poolCount: 10 }).tier).toBe("speculative");
    expect(classifyYield({ native: false, defiApy: 6, poolCount: 1 }).tier).toBe("speculative");
  });
});

describe("isNativeYieldBearing", () => {
  it("detects curated native tickers", () => {
    expect(isNativeYieldBearing({ ticker: "USDY" })).toBe(true);
    expect(isNativeYieldBearing({ ticker: "OUSG" })).toBe(true);
  });
  it("detects by backing type", () => {
    expect(isNativeYieldBearing({ ticker: "FOO", backingType: "Tokenized Treasury" })).toBe(true);
  });
  it("detects by accruing price in a plausible band", () => {
    expect(isNativeYieldBearing({ ticker: "BAR", price: 1.13, targetCurrency: "USD" })).toBe(true);
  });
  it("does NOT flag a $1 coin or a non-stable token trading way above peg", () => {
    expect(isNativeYieldBearing({ ticker: "USDC", price: 1.0, targetCurrency: "USD" })).toBe(false);
    expect(isNativeYieldBearing({ ticker: "RAI", price: 1.94, targetCurrency: "USD" })).toBe(false);
  });
});

import { describe, it, expect } from "vitest";
import { decideUpstreamCoin } from "./sync-upstream-catalogue";
import { STABLECOIN_OVERRIDES } from "../../shared/stablecoin-overrides";

describe("decideUpstreamCoin", () => {
  it("inserts a coin Stablecoin Intelligence doesn't have", () => {
    expect(decideUpstreamCoin("NEWUSD", false)).toBe("insert");
  });

  it("updates a coin Stablecoin Intelligence already has", () => {
    expect(decideUpstreamCoin("USDC", true)).toBe("update");
  });

  it("skips blank tickers", () => {
    expect(decideUpstreamCoin("", false)).toBe("skip-rejected");
    expect(decideUpstreamCoin("   ", false)).toBe("skip-rejected");
  });

  it("is case-insensitive on the ticker", () => {
    expect(decideUpstreamCoin("usdc", true)).toBe("update");
  });

  it("honors accept:false overrides even when the upstream lists the coin", () => {
    // Find a real reject from the override table (commodity/wrapper/governance).
    const rejected = Object.entries(STABLECOIN_OVERRIDES).find(([, o]) => o.accept === false)?.[0];
    expect(rejected, "expected at least one accept:false override").toBeTruthy();
    // Rejected regardless of whether it's new or already in the DB.
    expect(decideUpstreamCoin(rejected!, false)).toBe("skip-rejected");
    expect(decideUpstreamCoin(rejected!, true)).toBe("skip-rejected");
  });
});

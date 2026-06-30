import { describe, it, expect } from "vitest";
import { normalizeChainName, normalizeChains } from "./chain-normalize";

describe("normalizeChainName", () => {
  it("collapses case variants to one canonical name", () => {
    expect(normalizeChainName("Ethereum")).toBe("Ethereum");
    expect(normalizeChainName("ethereum")).toBe("Ethereum");
    expect(normalizeChainName("Celo")).toBe(normalizeChainName("celo"));
    expect(normalizeChainName("BERACHAIN")).toBe(normalizeChainName("berachain"));
  });

  it("merges slug + display + abbreviation variants of the same chain", () => {
    for (const v of ["Arbitrum One", "arbitrum-one", "arbitrum"]) expect(normalizeChainName(v)).toBe("Arbitrum");
    for (const v of ["BNB Smart Chain", "binance-smart-chain", "bnb", "bsc"]) expect(normalizeChainName(v)).toBe("BNB Chain");
    for (const v of ["op mainnet", "optimism", "Optimism", "optimistic-ethereum"]) expect(normalizeChainName(v)).toBe("Optimism");
    for (const v of ["polygon-pos", "Polygon", "matic"]) expect(normalizeChainName(v)).toBe("Polygon");
    expect(normalizeChainName("Avalanche C-Chain")).toBe("Avalanche");
  });

  it("keeps the new stablecoin-native chains", () => {
    expect(normalizeChainName("Plasma")).toBe("Plasma");
    expect(normalizeChainName("tempo")).toBe("Tempo");
  });

  it("drops free-text junk that leaked into the chain field", () => {
    for (const j of ["e.g.", "etc.).", "as a BEP-20 token", "Bridge Open Issuance", "platform"]) {
      expect(normalizeChainName(j)).toBe("");
    }
  });

  it("Title-cases unknown chains for consistent casing", () => {
    expect(normalizeChainName("berachain")).toBe("Berachain");
    expect(normalizeChainName("monad")).toBe("Monad");
  });

  it("normalizeChains dedupes a mixed list", () => {
    expect(normalizeChains(["Ethereum", "ethereum", "arbitrum-one", "Arbitrum One", "e.g."]))
      .toEqual(["Ethereum", "Arbitrum"]);
  });
});

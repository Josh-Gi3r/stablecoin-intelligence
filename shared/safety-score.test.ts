import { describe, it, expect } from "vitest";
import { computeSafetyScore, type SafetyInput } from "./safety-score";
import type { ReserveSnapshot } from "./reserves";

const NOW = new Date("2026-06-21T00:00:00Z").getTime();
const yearsAgo = (y: number) => new Date(NOW - y * 365 * 24 * 60 * 60 * 1000).toISOString();

const onChainReserves: ReserveSnapshot = {
  composition: { cash: 20, tbills: 80 },
  totalUsd: 1e9,
  asOf: "2026-06-01T00:00:00Z",
  fetchedAt: "2026-06-20T00:00:00Z",
  confidence: "on_chain",
  attestor: null,
  sourceUrl: "https://example.com",
};

const base = (over: Partial<SafetyInput>): SafetyInput => ({
  ticker: "TEST",
  marketCap: 5e9,
  volume24h: 1e9, // ratio 0.2 → deep liquidity
  pegDeviationPct: 0.02,
  backingType: "Fiat",
  chainCount: 8,
  createdAt: yearsAgo(3),
  licenseType: "NYDFS Trust",
  auditor: "Deloitte",
  now: NOW,
  ...over,
});

describe("computeSafetyScore", () => {
  it("rates a transparent, regulated, liquid, mature fiat coin an A with high confidence", () => {
    const s = computeSafetyScore(base({ reserves: onChainReserves }));
    expect(s.grade).toBe("A");
    expect(s.overall).toBeGreaterThanOrEqual(80);
    expect(s.confidence).toBe("high");
    expect(s.flags).not.toContain("no-reserves");
    expect(s.weights.reserves).toBeGreaterThan(0);
  });

  it("caps micro-cap coins below A — scale is itself a safety signal", () => {
    // Identical strong, regulated, liquid, transparent fundamentals as the A coin
    // above — only the market cap changes.
    const big = computeSafetyScore(base({ reserves: onChainReserves, marketCap: 5e9 }));
    expect(big.grade).toBe("A");
    // A near-zero-cap coin can't be "A — safest" no matter how clean it looks:
    // no liquidity, no track record. Mirrors live coins like VNST ($0.01M) that
    // were scoring A before this cap.
    const micro = computeSafetyScore(base({ reserves: onChainReserves, marketCap: 200_000 }));
    expect(micro.grade).not.toBe("A");
    expect(micro.overall!).toBeLessThanOrEqual(58);
    // Small-but-not-dead caps at B, not all the way to C.
    const small = computeSafetyScore(base({ reserves: onChainReserves, marketCap: 5_000_000 }));
    expect(small.grade).toBe("B");
    expect(small.overall!).toBeLessThanOrEqual(72);
  });

  it("does NOT punish a coin just for lacking reserve data — redistributes weight + caps confidence", () => {
    const withRes = computeSafetyScore(base({ reserves: onChainReserves }));
    const noRes = computeSafetyScore(base({ reserves: null }));
    expect(noRes.flags).toContain("no-reserves");
    expect(noRes.weights.reserves).toBe(0);
    expect(noRes.reserves.score).toBeNull();
    // Still a respectable score from the verifiable pillars...
    expect(noRes.overall!).toBeGreaterThanOrEqual(60);
    // ...but never "high" confidence without an attestation, and below the
    // otherwise-identical coin that DOES publish reserves.
    expect(noRes.confidence).not.toBe("high");
    expect(noRes.overall!).toBeLessThan(withRes.overall!);
  });

  it("monotonic in reserve tier: better attestation → higher score", () => {
    const strong = computeSafetyScore(base({ reserves: onChainReserves }));
    const weak = computeSafetyScore(base({ reserves: { ...onChainReserves, confidence: "self_reported" } }));
    expect(strong.overall!).toBeGreaterThan(weak.overall!);
  });

  it("penalises a de-pegged, dormant coin and flags it", () => {
    const s = computeSafetyScore(base({
      pegDeviationPct: 3, volume24h: 0, marketCap: 2e6, status: "dormant", reserves: null,
    }));
    expect(s.flags).toEqual(expect.arrayContaining(["depeg", "dormant", "no-reserves"]));
    expect(s.stability.score!).toBeLessThan(40);
    expect(["C", "D"]).toContain(s.grade);
  });

  it("scores an algorithmic stablecoin low on backing and flags it", () => {
    const algo = computeSafetyScore(base({ backingType: "Algorithmic", licenseType: null, auditor: null, reserves: null }));
    const fiat = computeSafetyScore(base({ reserves: null }));
    expect(algo.flags).toContain("algorithmic");
    expect(algo.backing.score!).toBeLessThan(fiat.backing.score!);
  });

  it("returns UNRATED (no number) for deprecated / institutional coins", () => {
    for (const status of ["deprecated", "institutional"] as const) {
      const s = computeSafetyScore(base({ status, reserves: null }));
      expect(s.grade).toBe("UNRATED");
      expect(s.overall).toBeNull();
      expect(s.flags).toContain(status);
    }
  });

  it("treats a brand-new launch as less mature", () => {
    const fresh = computeSafetyScore(base({ createdAt: yearsAgo(0), status: "new-launch", reserves: null }));
    const seasoned = computeSafetyScore(base({ reserves: null }));
    expect(fresh.flags).toContain("new-launch");
    expect(fresh.maturity.score!).toBeLessThan(seasoned.maturity.score!);
  });
});

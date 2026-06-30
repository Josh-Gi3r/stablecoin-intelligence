/**
 * Unit tests for two pieces of core, previously-untested logic:
 *  - validateAddress / quoteSend (swap-quotes.ts): the address guard + fee math
 *    behind the Send flow.
 *  - classify (classifier.ts): the accept/reject gate that decides catalogue
 *    membership — overrides win, then ticker presence, backing mechanism, and
 *    the market-cap floor.
 *
 * Pure functions, no DB/network.
 */
import { describe, it, expect } from "vitest";
import { validateAddress, quoteSend } from "./services/swap-quotes";
import { classify } from "./services/classifier";
import { STABLECOIN_OVERRIDES } from "@shared/stablecoin-overrides";

describe("validateAddress", () => {
  const EVM = "0x" + "a".repeat(40);
  const SOL = "So11111111111111111111111111111111111111112"; // wrapped-SOL mint (valid base58)

  it("rejects empty / whitespace-only", () => {
    expect(validateAddress("")).toMatchObject({ ok: false, chain: "unknown" });
    expect(validateAddress("   ").ok).toBe(false);
  });
  it("accepts a well-formed EVM address (0x + 40 hex)", () => {
    expect(validateAddress(EVM)).toEqual({ ok: true, chain: "evm" });
  });
  it("rejects EVM addresses of the wrong length", () => {
    expect(validateAddress("0x" + "a".repeat(39)).ok).toBe(false);
    expect(validateAddress("0x" + "a".repeat(41)).ok).toBe(false);
  });
  it("rejects EVM addresses with non-hex characters", () => {
    expect(validateAddress("0x" + "z".repeat(40)).ok).toBe(false);
  });
  it("accepts a well-formed Solana base58 address", () => {
    expect(validateAddress(SOL)).toEqual({ ok: true, chain: "solana" });
  });
  it("rejects too-short / non-base58 strings", () => {
    expect(validateAddress("abc").ok).toBe(false);
    expect(validateAddress("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl").ok).toBe(false); // 0,O,I,l excluded from base58
  });
  it("trims surrounding whitespace before validating", () => {
    expect(validateAddress(`  ${EVM}  `)).toEqual({ ok: true, chain: "evm" });
  });
});

describe("quoteSend", () => {
  it("uses the per-network fee and computes netReceived", () => {
    const q = quoteSend({ ticker: "usdc", amount: 100, network: "ethereum" });
    expect(q.ticker).toBe("USDC"); // uppercased
    expect(q.network).toBe("ethereum");
    expect(q.estimatedFee).toBe(0.42);
    expect(q.netReceived).toBeCloseTo(99.58, 5);
  });
  it("falls back to a default fee for unknown networks", () => {
    expect(quoteSend({ ticker: "USDT", amount: 50, network: "wildchain" }).estimatedFee).toBe(0.002);
  });
  it("clamps negative amounts to 0", () => {
    const q = quoteSend({ ticker: "USDC", amount: -5, network: "base" });
    expect(q.amount).toBe(0);
    expect(q.netReceived).toBe(0);
  });
});

describe("classify", () => {
  it("rejects when there is no ticker symbol", () => {
    const r = classify({ llama: { circulating: { peggedUSD: 1_000_000 } } } as any);
    expect(r.accept).toBe(false);
    expect(r.reason).toMatch(/no ticker/i);
  });

  it("accepts a fiat-backed coin with a positive market cap", () => {
    const r = classify({
      llama: { symbol: "zztestusd", pegMechanism: "fiat-backed", circulating: { peggedUSD: 1_000_000 } },
    } as any);
    expect(r.accept).toBe(true);
    expect(r.ticker).toBe("ZZTESTUSD");
    expect(r.source).toBe("classifier");
  });

  it("accepts when market cap is null (sync fills it in later)", () => {
    expect(classify({ llama: { symbol: "zznewusd", pegMechanism: "fiat-backed" } } as any).accept).toBe(true);
  });

  it("rejects a commodity-backed mechanism", () => {
    const r = classify({
      llama: { symbol: "zztestau", pegMechanism: "commodity-backed", circulating: { peggedUSD: 1_000_000 } },
    } as any);
    expect(r.accept).toBe(false);
    expect(r.reason).toMatch(/not accepted/i);
  });

  it("rejects a zero or negative market cap", () => {
    expect(classify({ llama: { symbol: "zzdead", circulating: { peggedUSD: 0 } } } as any).accept).toBe(false);
    expect(classify({ llama: { symbol: "zzdead", circulating: { peggedUSD: -5 } } } as any).accept).toBe(false);
  });

  it("lets an explicit override force-accept (source = override)", () => {
    const hit = Object.entries(STABLECOIN_OVERRIDES).find(([, v]) => v.accept === true);
    if (!hit) return;
    const [ticker] = hit;
    const r = classify({ llama: { symbol: ticker, circulating: { peggedUSD: 1_000_000 } } } as any);
    expect(r.source).toBe("override");
    expect(r.accept).toBe(true);
  });

  it("lets an explicit override force-reject even a valid-looking coin", () => {
    const hit = Object.entries(STABLECOIN_OVERRIDES).find(([, v]) => v.accept === false);
    if (!hit) return;
    const [ticker] = hit;
    const r = classify({
      llama: { symbol: ticker, pegMechanism: "fiat-backed", circulating: { peggedUSD: 1_000_000 } },
    } as any);
    expect(r.source).toBe("override");
    expect(r.accept).toBe(false);
  });
});

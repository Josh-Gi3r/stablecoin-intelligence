/**
 * Swap-quote bridge. Computes stablecoin swap quotes off our live price feed
 * (publicStablecoins table, fed by CoinGecko + DeFiLlama via sync-stablecoins).
 *
 * v1 derives the quote from the cached DB prices — no extra external API call
 * needed because the rate moves slowly enough that 15-min freshness is fine.
 *
 * History: this file used to be named for a hypothetical trading API because the v0 plan was
 * to proxy through a hypothetical trading API. That API never existed as
 * a public product, so the file does (and always did) just a local rate
 * computation. Renamed for honesty.
 */

import { getDb } from "../db";
import { sql } from "drizzle-orm";

export type SwapQuote = {
  fromTicker: string;
  toTicker: string;
  fromAmount: number;
  toAmount: number;
  rate: number;          // 1 from = rate to
  inversePriceUsd: number;
  feeBps: number;
  slippageBps: number;
  source: "db-prices" | "fallback";
  asOf: string;
};

/**
 * Returns a swap quote with no execution. The caller picks the from and to
 * tickers and a positive from amount. The quote is good for ~15 minutes,
 * which matches our underlying market-data sync cadence.
 */
export async function getSwapQuote(input: {
  fromTicker: string;
  toTicker: string;
  fromAmount: number;
}): Promise<SwapQuote> {
  const fromTicker = input.fromTicker.toUpperCase();
  const toTicker = input.toTicker.toUpperCase();
  const _fa = Number(input.fromAmount);
  const fromAmount = Number.isFinite(_fa) ? Math.max(0, _fa) : 0;

  const db = getDb();
  let fromPrice = 1;
  let toPrice = 1;
  let source: SwapQuote["source"] = "fallback";

  if (db) {
    try {
      // Columns are `ticker` (varchar) and `price` (varchar). The previous
      // version of this file used `symbol` and `currentPrice` — neither of
      // which exist on the publicStablecoins table — so every quote was
      // silently 1:1.
      const result = await db.execute<any>(sql`
        SELECT "ticker", "price"
        FROM "publicStablecoins"
        WHERE upper("ticker") IN (${fromTicker}, ${toTicker})
          AND "price" IS NOT NULL
          AND "price" != ''
      `);
      const rows: any[] = (result as any).rows ?? [];
      for (const r of rows) {
        const t = String(r.ticker || "").toUpperCase();
        const p = Number(r.price);
        if (!Number.isFinite(p) || p <= 0) continue;
        if (t === fromTicker) fromPrice = p;
        if (t === toTicker) toPrice = p;
      }
      if (rows.length > 0) source = "db-prices";
    } catch (err) {
      console.warn("[swap-quotes] price lookup failed:", err);
    }
  }

  const rate = toPrice > 0 ? fromPrice / toPrice : 1;
  const grossOut = fromAmount * rate;
  // 5 bps swap fee, 2 bps slippage assumption. Editorial defaults until we
  // wire a real DEX aggregator quote (1inch / 0x / LiFi).
  const feeBps = 5;
  const slippageBps = 2;
  const netOut = grossOut * (1 - (feeBps + slippageBps) / 10_000);

  return {
    fromTicker,
    toTicker,
    fromAmount,
    toAmount: Number(netOut.toFixed(6)),
    rate: Number(rate.toFixed(8)),
    inversePriceUsd: fromPrice,
    feeBps,
    slippageBps,
    source,
    asOf: new Date().toISOString(),
  };
}

/**
 * Recipient-address sanity check for the /send page. Accepts EVM and Solana
 * addresses without pulling in ethers or @solana/web3.
 */
export function validateAddress(address: string): {
  ok: boolean;
  chain: "evm" | "solana" | "unknown";
  reason?: string;
} {
  const a = (address ?? "").trim();
  if (!a) return { ok: false, chain: "unknown", reason: "Address is required" };
  if (/^0x[a-fA-F0-9]{40}$/.test(a)) return { ok: true, chain: "evm" };
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return { ok: true, chain: "solana" };
  return { ok: false, chain: "unknown", reason: "Address does not match an EVM (0x...) or Solana format" };
}

export function quoteSend(input: { ticker: string; amount: number; network: string }) {
  // Per-network flat fee approximation in stablecoin units. Real fees come
  // from the wallet at signing time; this is a "feels-honest" estimate.
  const networkFees: Record<string, number> = {
    ethereum: 0.42,
    base:     0.001,
    arbitrum: 0.003,
    optimism: 0.002,
    polygon:  0.001,
    solana:   0.0005,
  };
  const network = (input.network ?? "base").toLowerCase();
  const fee = networkFees[network] ?? 0.002;
  const ticker = (input.ticker ?? "USDC").toUpperCase();
  const _amt = Number(input.amount);
  const amount = Number.isFinite(_amt) ? Math.max(0, _amt) : 0;
  return {
    ticker,
    network,
    amount,
    estimatedFee: fee,
    netReceived: Math.max(0, amount - fee),
    asOf: new Date().toISOString(),
  };
}

/**
 * Unit tests for buildCandidates (catalogue-sync.ts) — the upstream-merge +
 * canonical de-ambiguation that decides which rows the sync even classifies.
 *
 * The critical behaviour: CoinGecko/DeFiLlama list every chain + bridge
 * deployment as its own entry, all sharing one symbol (USDT → Tether +
 * Osmosis allUSDT + Map Bridged USDT + …). buildCandidates must collapse each
 * such group to ONE canonical parent — otherwise the classifier runs per
 * variant and the UPDATE pass overwrites the canonical DB row N times, which
 * once rewrote USDT's coingeckoId to "osmosis-allusdt" with a $625K mcap.
 *
 * Pure function — only reads id/symbol/name (+ gecko_id); inputs are minimal.
 */
import { describe, it, expect } from "vitest";
import { buildCandidates } from "./services/catalogue-sync";

const cg = (id: string, symbol: string, name: string) => ({ id, symbol, name }) as any;
const llama = (symbol: string, name: string, gecko_id?: string) =>
  ({ symbol, name, gecko_id }) as any;

describe("buildCandidates", () => {
  it("matches a DefiLlama coin to its CoinGecko peer by gecko_id", () => {
    const out = buildCandidates(
      [cg("usd-coin", "USDC", "USD Coin")],
      [llama("USDC", "USDC", "usd-coin")],
    );
    expect(out).toHaveLength(1);
    expect(out[0].cg?.id).toBe("usd-coin");
    expect(out[0].llama?.symbol).toBe("USDC");
  });

  it("matches by symbol when DefiLlama has no gecko_id", () => {
    const out = buildCandidates([cg("dai", "DAI", "Dai")], [llama("DAI", "Dai")]);
    expect(out).toHaveLength(1);
    expect(out[0].cg?.id).toBe("dai");
    expect(out[0].llama).toBeTruthy();
  });

  it("includes CoinGecko-only coins that have no DefiLlama peer", () => {
    const out = buildCandidates([cg("newcoin", "NEW", "New Stable")], []);
    expect(out).toHaveLength(1);
    expect(out[0].cg?.id).toBe("newcoin");
    expect(out[0].llama).toBeUndefined();
  });

  it("keeps genuinely distinct coins separate", () => {
    const out = buildCandidates(
      [cg("usd-coin", "USDC", "USD Coin"), cg("tether", "USDT", "Tether")],
      [],
    );
    expect(out).toHaveLength(2);
    expect(out.map((c) => c.cg?.id).sort()).toEqual(["tether", "usd-coin"]);
  });

  it("collapses same-ticker chain/bridge variants to the canonical parent (the USDT-rewrite bug)", () => {
    const out = buildCandidates(
      [
        cg("osmosis-allusdt", "USDT", "Osmosis allUSDT"),
        cg("tether", "USDT", "Tether"),
        cg("map-bridged-usdt-map", "USDT", "Map Bridged USDT (Map)"),
      ],
      [],
    );
    // One canonical candidate, and it MUST be the real Tether — not a bridged
    // deployment whose cgId/mcap would otherwise overwrite the canonical row.
    expect(out).toHaveLength(1);
    expect(out[0].cg?.id).toBe("tether");
  });
});

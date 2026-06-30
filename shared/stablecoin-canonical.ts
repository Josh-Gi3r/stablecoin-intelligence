/**
 * CANONICAL MERGE PRIMITIVES — the single source of truth.
 *
 * `publicStablecoins` stores one row per on-chain deployment. CoinGecko /
 * DeFiLlama list every chain + bridge variant as its own entry ("Tether",
 * "Osmosis allUSDT", "Map Bridged USDT (Map)", "DAI on PulseChain",
 * "USD1 [Old]"…) and each variant carries the SAME parent market cap.
 *
 * Everything that collapses deployments to one asset — the read-side merge
 * (server/routers/stablecoins.ts), the dedupe sweep
 * (server/scripts/dedupe-stablecoins.ts) and the catalogue-sync reconciler
 * (server/services/catalogue-sync.ts) — MUST use the helpers here so the
 * directory, the headline count and the DB all agree on (a) what the canonical
 * grouping key is and (b) which row in a group is the "real" one.
 *
 * Do NOT fork this logic. Do NOT weaken the merge. If two genuinely different
 * projects share a ticker, register the split in TICKER_COLLISION_SPLITS —
 * never by removing the merge. (See CLAUDE.md "Stablecoin canonical merge".)
 */

// Names that mark a row as a chain/bridge/legacy DEPLOYMENT rather than the
// canonical parent. Anything matching is pushed to the back of its group.
export const VARIANT_NAME_RE =
  /\b(bridged|wrapped|on\s+\w|\[old\]|\.e\b|all[a-z]*usd|osmosis|pulsechain|portal|wormhole|multichain|mapped)\b|\(.+\)/i;

export type TickerCollisionSplit = {
  /** Stable sub-group id appended to the ticker, e.g. "lighthouse". */
  groupId: string;
  /** coingeckoIds that belong to THIS distinct project under the ticker. */
  coingeckoIds: string[];
  /** Optional human note for whoever reads this map later. */
  label?: string;
};

/**
 * Tickers that host MORE THAN ONE genuinely different project.
 *
 * Keyed by UPPERCASE ticker. Each entry routes a set of coingeckoIds to a
 * distinct canonical group so the merge / sweep keep them as separate assets
 * instead of collapsing two real coins into one row.
 *
 * Populated 2026-05-26 from the live catalogue audit. Without these splits,
 * the canonical merge picks ONE row per ticker and silently hides the rest —
 * e.g. Mountain Protocol USDM vanishes behind MegaUSD, StraitsX XUSD vanishes
 * behind Overnight.fi xUSD. This is the *only* sanctioned way to handle a
 * collision. Add an entry here; never special-case by disabling the merge.
 */
export const TICKER_COLLISION_SPLITS: Record<string, TickerCollisionSplit[]> = {
  USDM: [
    { groupId: "mountain", coingeckoIds: ["mountain-protocol-usdm"], label: "Mountain Protocol USDM (regulated, Bermuda)" },
    { groupId: "mega",     coingeckoIds: ["megausd"],                label: "MegaUSD (different project)" },
  ],
  XUSD: [
    { groupId: "straitsx",  coingeckoIds: ["straitsx-xusd"],                          label: "StraitsX XUSD (Singapore SGD)" },
    { groupId: "overnight", coingeckoIds: ["overnight-fi-usd-arbitrum-one", "overnight-fi-usd"], label: "Overnight.fi xUSD" },
    { groupId: "compx",     coingeckoIds: ["compx-xusd"],                             label: "CompX xUSD" },
    { groupId: "babelfish", coingeckoIds: ["xusd-babelfish"],                         label: "XUSD by Babelfish" },
    { groupId: "xdollar",   coingeckoIds: ["xdollar-stablecoin"],                     label: "xDollar Stablecoin" },
  ],
  PUSD: [
    { groupId: "plume",      coingeckoIds: ["plume-usd"],      label: "Plume USD (Plume Network)" },
    { groupId: "polymarket", coingeckoIds: ["polymarket-usd"], label: "Polymarket USD" },
    { groupId: "palm",       coingeckoIds: ["palm-usd"],       label: "Palm USD" },
    { groupId: "pleasing",   coingeckoIds: ["pleasing-usd"],   label: "Pleasing USD" },
  ],
  MUSD: [
    { groupId: "metamask", coingeckoIds: ["metamask-usd"], label: "MetaMask USD" },
    { groupId: "mstable",  coingeckoIds: ["mstable-usd"],  label: "mStable USD" },
    { groupId: "meta",     coingeckoIds: ["meta-usd"],     label: "Meta USD (separate project)" },
  ],
  USDX: [
    { groupId: "stables-labs", coingeckoIds: ["stables-labs-usdx"], label: "Stables Labs USDX" },
    { groupId: "hex-trust",    coingeckoIds: ["hex-trust-usd"],     label: "Hex Trust USD" },
    { groupId: "kava",         coingeckoIds: ["usdx"],              label: "USDX (Kava)" },
  ],
  USX: [
    { groupId: "dforce", coingeckoIds: ["token-dforce-usd", "usx"], label: "dForce USD" },
    { groupId: "usx-2",  coingeckoIds: ["usx-2"],                   label: "USX-2 (separate)" },
  ],
  USDA: [
    { groupId: "angle",  coingeckoIds: ["usda"],         label: "USDA (Angle Protocol)" },
    { groupId: "anzens", coingeckoIds: ["anzens-usda"],  label: "Anzens USDA" },
    { groupId: "auro",   coingeckoIds: ["auro-usda"],    label: "AURO USDA" },
  ],
  YUSD: [
    { groupId: "aegis",   coingeckoIds: ["aegis-yusd"],     label: "Aegis YUSD" },
    { groupId: "yieldfi", coingeckoIds: ["yieldfi-ytoken"], label: "YieldFi yToken" },
    { groupId: "yusd",    coingeckoIds: ["yusd-stablecoin"], label: "YUSD Stablecoin" },
  ],
  USDZ: [
    { groupId: "anzen",   coingeckoIds: ["anzen-usdz"],   label: "Anzen USDZ" },
    { groupId: "zedxion", coingeckoIds: ["zedxion-usdz"], label: "Zedxion USDZ" },
  ],
  EUSD: [
    { groupId: "electronic", coingeckoIds: ["electronic-usd"],          label: "Electronic USD (Reserve)" },
    { groupId: "lybra",      coingeckoIds: ["eusd-by-lybra-finance"],   label: "Lybra eUSD" },
    { groupId: "aryze",      coingeckoIds: ["aryze-eusd"],              label: "Aryze eUSD" },
    { groupId: "anzen",      coingeckoIds: ["anzen-electronic-usd"],    label: "Anzen Electronic USD" },
  ],
  IUSD: [
    { groupId: "indigo",   coingeckoIds: ["indigo-protocol-iusd"], label: "Indigo Protocol iUSD" },
    { groupId: "infinifi", coingeckoIds: ["infinifi-usd"],         label: "InfiniFi USD" },
  ],
  USDR: [
    { groupId: "stablr", coingeckoIds: ["stablr-usd"], label: "StablR USD" },
    { groupId: "ring",   coingeckoIds: ["ring-usd"],   label: "Ring USD" },
  ],
  USDCX: [
    { groupId: "stacks",    coingeckoIds: ["usdcx", "usdcx-stacks"], label: "USDCx (Stacks)" },
    { groupId: "movement",  coingeckoIds: ["usdcx-movement"],         label: "USDCx (Movement)" },
  ],
  USDV: [
    { groupId: "solomon",  coingeckoIds: ["solomon-usdv"],  label: "Solomon USDv" },
    { groupId: "verified", coingeckoIds: ["verified-usd"],  label: "Verified USD" },
  ],
  USDF: [
    { groupId: "falcon",         coingeckoIds: ["falcon-finance", "falcon-usd"],       label: "Falcon USD (Falcon Finance)" },
    { groupId: "aster",          coingeckoIds: ["astherus-usdf", "aster-usdf"],        label: "Aster USDF" },
    { groupId: "flow-pyusd",     coingeckoIds: ["flow-bridged-pyusd-flow"],            label: "Flow Bridged PYUSD (mis-tickered as USDF)" },
  ],
  DUSD: [
    { groupId: "decentralized", coingeckoIds: ["decentralized-usd"], label: "Decentralized USD" },
    { groupId: "standx",        coingeckoIds: ["standx-dusd"],       label: "StandX DUSD" },
    { groupId: "dtrinity",      coingeckoIds: ["dtrinity-usd"],      label: "dTRINITY USD" },
    { groupId: "alto",          coingeckoIds: ["alto-dusd"],         label: "Alto DUSD" },
  ],
  JUSD: [
    { groupId: "jasset",  coingeckoIds: ["jasset-jusd"], label: "jAsset jUSD" },
    { groupId: "jusd",    coingeckoIds: ["jusd"],        label: "JUSD (standalone)" },
    { groupId: "jigsaw",  coingeckoIds: ["jigsaw-usd"],  label: "Jigsaw USD" },
  ],
  USDN: [
    { groupId: "noble",   coingeckoIds: ["noble-dollar", "noble-dollar-usdn"], label: "Noble Dollar (Cosmos)" },
    { groupId: "smardex", coingeckoIds: ["smardex-usdn"],                       label: "SMARDEX USDN" },
    { groupId: "neptune", coingeckoIds: ["neptune-usd"],                        label: "Neptune USD (separate)" },
  ],
  RUSD: [
    { groupId: "reservoir",  coingeckoIds: ["reservoir-rusd", "reservoir-stablecoin"], label: "Reservoir rUSD" },
    { groupId: "redeemable", coingeckoIds: ["redeemable-usd"],                          label: "Redeemable USD" },
    { groupId: "fx",         coingeckoIds: ["fx-rusd"],                                 label: "f(x) rUSD" },
    { groupId: "royal",      coingeckoIds: ["royal-dollar"],                            label: "Royal Dollar" },
    { groupId: "ring",       coingeckoIds: ["ring-usd"],                                label: "Ring USD" },
  ],
};

/**
 * The canonical grouping key. Same return value ⇒ same asset ⇒ one row.
 *
 * Defaults to the uppercase ticker symbol. Only when a ticker is registered
 * in TICKER_COLLISION_SPLITS do we sub-divide it by coingeckoId so genuinely
 * different projects stay apart.
 */
export function canonicalGroupId(
  ticker: string,
  coingeckoId?: string | null,
): string {
  let t = (ticker || '').trim().toUpperCase();
  if (!t) return '';

  // Strip well-known chain / variant suffixes BEFORE looking up collision
  // splits so e.g. `EURC.E` collapses into `EURC`, `USDT0` into `USDT`,
  // `DAI-MATIC` into `DAI`. Without this strip, the merge keys are
  // unique-per-deployment and the directory shows 3-4 rows of the same
  // asset (this is exactly the leak Josh saw with EURC.E / WBTC.E).
  //
  // Order matters: peel from the end so we don't bite into a ticker like
  // `USDS` (no suffix) or `USD3` (real coin). The strip is conservative —
  // it only removes patterns that are known not to belong to a real
  // stand-alone stablecoin ticker.
  // Trailing `.E`, `.B`, `.SOL`, `.M`, `.E2`, `.N` (Noble), `(V2)`, `(OLD)`, `(MATIC)`
  t = t.replace(/\((?:V\d+|OLD|NEW|MATIC|BSC|ARB|OP|BASE)\)$/i, '');
  t = t.replace(/\.(?:E|B|SOL|M|E2|N|MATIC|ARB|OP|BASE)$/i, '');
  // Trailing chain hyphen suffix: `-MATIC`, `-HYPER`, `-SOL`, `-BSC`, `-ARB`, `-OP`, `-BASE`
  t = t.replace(/-(?:MATIC|HYPER|SOL|BSC|ARB|OP|BASE|AVAX|ETH|POLYGON|GNOSIS)$/i, '');
  // Trailing single digit `0` ONLY when it suffixes a longer known stable
  // (USDT0 → USDT, USDC0 → USDC) — not USD0 itself which is a real coin.
  t = t.replace(/^(USDT|USDC|DAI|FRAX|FDUSD)0$/i, '$1');
  // Re-uppercase after the strip
  t = t.toUpperCase();

  const splits = TICKER_COLLISION_SPLITS[t];
  if (splits && splits.length) {
    const cg = (coingeckoId || '').toLowerCase();
    for (const s of splits) {
      if (s.coingeckoIds.some((x) => x.toLowerCase() === cg)) {
        return `${t}::${s.groupId}`;
      }
    }
  }
  return t;
}

/**
 * Lower = more canonical. Picks the real parent over a deployment even when
 * both carry the same parent market cap. Bridged/wrapped/chain-suffixed names
 * are heavily penalised; a hyphenated coingeckoId ("dai-on-pulsechain") loses
 * to the clean one ("dai"); a ticker that survives the canonical strip
 * unchanged (it IS the canonical) beats a ticker that had to be stripped to
 * match (e.g. USDT0 → USDT — the USDT row is canonical, USDT0 is the variant);
 * shorter clean names win the final tiebreak.
 *
 * Used identically by the read merge, the sweep and catalogue-sync so the row
 * the directory shows is always the row the DB keeps. If you change this,
 * change [[shared/stablecoin-canonical canonicalGroupId]] too — they must
 * agree on which row is the canonical primary.
 */
export function variantPenaltyBy(name: string, cgId: string, ticker?: string | null): number {
  let p = 0;
  if (VARIANT_NAME_RE.test(name || '')) p += 100;
  if ((cgId || '').includes('-')) p += 10;
  // Canonical-ticker bonus: if the ticker was modified by the canonical strip
  // (e.g. USDT0 → USDT, EURC.E → EURC, DAI-MATIC → DAI) this row is a chain
  // variant masquerading as a primary. Penalise heavily so the un-stripped
  // ticker wins the tiebreak even when its name is longer ("Tether" vs
  // "USDT0"). Without this fix, dedupe retires the real USDT in favour of
  // USDT0 because "USDT0" (5 chars) beats "Tether" (6 chars) on name length.
  if (ticker) {
    const upper = ticker.trim().toUpperCase();
    const stripped = canonicalGroupId(ticker, cgId);
    if (upper !== stripped) p += 50;
  }
  p += (name || '').length / 1000;
  return p;
}

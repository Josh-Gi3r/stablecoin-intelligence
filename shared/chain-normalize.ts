/**
 * Canonical chain-name normalization.
 *
 * The raw `blockchains` field mixes CoinGecko platform slugs ("arbitrum-one",
 * "polygon-pos", "binance-smart-chain"), DeFiLlama names, and free display text
 * ("Arbitrum One", "BNB Smart Chain") — AND inconsistent casing ("Ethereum" vs
 * "ethereum"). Aggregated across coins, the same chain appeared under 2–3 labels,
 * inflating the chain count and fragmenting the directory's chain filter (filter
 * "Arbitrum" and you'd miss coins tagged "arbitrum-one").
 *
 * `normalizeChainName(raw)` returns ONE canonical display name per chain (or '' to
 * drop junk). Strategy: clean → key (lowercase, separators → spaces) → alias map
 * for the chains that need explicit branding/merging → Title Case fallback for
 * everything else (which collapses all the pure case-variant dups generically).
 */

// Normalized key (lowercase, hyphens/underscores → spaces) → canonical display.
const CHAIN_CANONICAL: Record<string, string> = {
  ethereum: 'Ethereum', eth: 'Ethereum', 'ethereum erc 20': 'Ethereum', 'ethereum mainnet': 'Ethereum', erc20: 'Ethereum',
  arbitrum: 'Arbitrum', 'arbitrum one': 'Arbitrum',
  'arbitrum nova': 'Arbitrum Nova',
  polygon: 'Polygon', 'polygon pos': 'Polygon', matic: 'Polygon', 'matic network': 'Polygon',
  'polygon zkevm': 'Polygon zkEVM',
  bnb: 'BNB Chain', 'bnb smart chain': 'BNB Chain', 'binance smart chain': 'BNB Chain', bsc: 'BNB Chain', binancecoin: 'BNB Chain', binance: 'BNB Chain', bep20: 'BNB Chain',
  opbnb: 'opBNB',
  optimism: 'Optimism', 'op mainnet': 'Optimism', op: 'Optimism', 'optimistic ethereum': 'Optimism',
  avalanche: 'Avalanche', 'avalanche c chain': 'Avalanche', avax: 'Avalanche',
  base: 'Base', 'base l2': 'Base',
  solana: 'Solana', sol: 'Solana',
  tron: 'Tron', trc20: 'Tron',
  gnosis: 'Gnosis', 'gnosis chain': 'Gnosis', xdai: 'Gnosis',
  zksync: 'zkSync', 'zksync era': 'zkSync', 'zksync lite': 'zkSync Lite',
  hedera: 'Hedera', 'hedera hashgraph': 'Hedera',
  harmony: 'Harmony', 'harmony shard 0': 'Harmony',
  near: 'NEAR', 'near protocol': 'NEAR',
  sui: 'Sui', 'sui network': 'Sui',
  aptos: 'Aptos',
  ton: 'TON', 'the open network': 'TON',
  celo: 'Celo', fantom: 'Fantom', sonic: 'Sonic',
  flare: 'Flare', 'flare network': 'Flare',
  linea: 'Linea', blast: 'Blast', mantle: 'Mantle', scroll: 'Scroll', metis: 'Metis', mode: 'Mode', manta: 'Manta', fraxtal: 'Fraxtal',
  hyperevm: 'HyperEVM', hyperliquid: 'Hyperliquid', 'hyperliquid l1': 'Hyperliquid',
  berachain: 'Berachain', monad: 'Monad', katana: 'Katana', ink: 'Ink',
  stellar: 'Stellar', algorand: 'Algorand', cardano: 'Cardano',
  iotex: 'IoTeX', kaia: 'Kaia', klaytn: 'Kaia',
  plasma: 'Plasma', tempo: 'Tempo',
  cronos: 'Cronos', core: 'Core', bob: 'BOB', 'bob network': 'BOB',
  bsquared: 'BSquared', 'bsquared network': 'BSquared',
  'edu chain': 'EDU Chain', etherlink: 'Etherlink',
  defichain: 'DeFiChain', dogechain: 'Dogechain',
  bittorrent: 'BitTorrent', 'bittorrent chain': 'BitTorrent',
  eos: 'EOS', icp: 'ICP', goat: 'GOAT',
};

// Free-text fragments that leaked into the chain field and are not chains.
function isJunkChain(key: string, lowered: string): boolean {
  if (key.length < 2) return true;
  if (/(^|\b)(e g|etc|i e|eg)($|\b)/.test(key)) return true;
  if (/\b(token|issuance|platform|compatible|multi chain|and more|others|various|as a|such as)\b/.test(key)) return true;
  if (/(e\.g|etc\.|i\.e)/.test(lowered)) return true;
  if (!/[a-z0-9]/.test(key)) return true; // pure punctuation
  return false;
}

const titleCase = (key: string): string =>
  key.split(' ').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

/** Canonical display name for one raw chain label, or '' to drop it. */
export function normalizeChainName(raw: string): string {
  let s = String(raw).trim();
  s = s.replace(/^\[+|\]+$/g, '');
  s = s.replace(/^['"`]+|['"`]+$/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  const parenIdx = s.indexOf('(');
  if (parenIdx > 0) s = s.slice(0, parenIdx).trim();
  if (!s) return '';
  const key = s.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (isJunkChain(key, s.toLowerCase())) return '';
  return CHAIN_CANONICAL[key] ?? titleCase(key);
}

/** Normalize + dedupe a list of raw chain labels into canonical names. */
export function normalizeChains(raws: Iterable<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raws) {
    const n = normalizeChainName(r);
    if (!n) continue;
    const k = n.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

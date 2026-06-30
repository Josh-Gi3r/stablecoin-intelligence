/**
 * Curated leader list — handles monitored via Apify for the Voices strip.
 * Real-time post fetching happens server-side; this file is the static curation list.
 *
 * Tiers are deliberately precise so the section reads honestly: a wallet
 * founder is not a stablecoin issuer, an L2 lead is not a PSP, etc.
 */

export type VoiceTier =
  | "issuer"
  | "psp"
  | "wallet"
  | "chain"
  | "researcher"
  | "media"
  | "regulator";

export type Voice = {
  handle: string; // without @
  displayName: string;
  role: string;
  tier: VoiceTier;
  avatarUrl?: string; // fallback to X avatar if not set
};

export const VOICES: Voice[] = [
  // ── Stablecoin issuers ────────────────────────────────────────────────────
  { handle: "jerallaire",   displayName: "Jeremy Allaire",     role: "Circle CEO (USDC)",                tier: "issuer" },
  { handle: "paoloardoino", displayName: "Paolo Ardoino",      role: "Tether CEO (USDT)",                tier: "issuer" },
  { handle: "cascarilla",   displayName: "Charles Cascarilla", role: "Paxos CEO (PYUSD, USDG)",          tier: "issuer" },
  { handle: "leptokurtic_", displayName: "Guy Young",          role: "Ethena founder (USDe)",            tier: "issuer" },
  { handle: "Houlgrave",    displayName: "Houlgrave",          role: "Stablecoin operator",              tier: "issuer" },

  // ── Payment service providers / card ops ─────────────────────────────────
  { handle: "raagulanpathy",displayName: "Raagulan Pathy",     role: "Kast CEO",                         tier: "psp" },
  { handle: "kastxyz",      displayName: "Kast",               role: "Stablecoin payments + cards",      tier: "psp" },

  // ── Wallets / connection infrastructure ──────────────────────────────────
  { handle: "pedrouid",     displayName: "Pedro Gomes",        role: "Reown / WalletConnect founder",    tier: "wallet" },
  { handle: "WalletConnect",displayName: "WalletConnect",      role: "WalletConnect / Reown",            tier: "wallet" },

  // ── Chains / L2 / settlement infra ───────────────────────────────────────
  { handle: "jessepollak",  displayName: "Jesse Pollak",       role: "Coinbase Base lead",               tier: "chain" },
  { handle: "austin_federa",displayName: "Austin Federa",      role: "Solana Foundation",                tier: "chain" },
  { handle: "aeyakovenko",  displayName: "Anatoly Yakovenko",  role: "Solana co-founder",                tier: "chain" },

  // ── Researchers ──────────────────────────────────────────────────────────
  { handle: "nic__carter",  displayName: "Nic Carter",         role: "Castle Island Ventures",           tier: "researcher" },
  { handle: "adamscochran", displayName: "Adam Cochran",       role: "CEHV partner",                     tier: "researcher" },
  { handle: "tarunchitra",  displayName: "Tarun Chitra",       role: "Gauntlet, on-chain risk",          tier: "researcher" },

  // ── Media ────────────────────────────────────────────────────────────────
  { handle: "dlnewsinfo",   displayName: "DL News",            role: "Stablecoin coverage",              tier: "media" },
  { handle: "matt_levine",  displayName: "Matt Levine",        role: "Bloomberg Money Stuff",            tier: "media" },
  { handle: "RyanSAdams",   displayName: "Ryan Sean Adams",    role: "Bankless",                         tier: "media" },
];

export function getVoiceByHandle(handle: string): Voice | undefined {
  return VOICES.find((v) => v.handle.toLowerCase() === handle.toLowerCase());
}

export const TIER_COLORS: Record<VoiceTier, { bg: string; text: string; label: string }> = {
  issuer:     { bg: "bg-blue-100",   text: "text-blue-700",   label: "ISSUER" },
  psp:        { bg: "bg-orange-100", text: "text-orange-700", label: "PSP" },
  wallet:     { bg: "bg-purple-100", text: "text-purple-700", label: "WALLET" },
  chain:      { bg: "bg-slate-200",  text: "text-slate-700",  label: "CHAIN" },
  researcher: { bg: "bg-lime-100",   text: "text-lime-800",   label: "RESEARCHER" },
  media:      { bg: "bg-red-100",    text: "text-red-700",    label: "MEDIA" },
  regulator:  { bg: "bg-cyan-100",   text: "text-cyan-700",   label: "REGULATOR" },
};

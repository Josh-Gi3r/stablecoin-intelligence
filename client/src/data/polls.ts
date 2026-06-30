/**
 * Polls for the Wire. Anonymous voting via localStorage per visitor.
 * Vote counts are seeded; persists in localStorage until DB-backed in Phase 5.
 */

export type PollOption = {
  id: string;
  label: string;
  voteCount: number;
};

export type Poll = {
  id: string;
  question: string;
  options: PollOption[];
  expiresAt: string;
  publishedAt: string;
};

export const POLLS: Poll[] = [
  {
    id: "poll-tier-1",
    question: "Which stablecoin will dominate by end of 2026?",
    options: [
      { id: "usdt", label: "USDT (Tether)", voteCount: 487 },
      { id: "usdc", label: "USDC (Circle)", voteCount: 412 },
      { id: "usde", label: "USDe (Ethena)", voteCount: 198 },
      { id: "pyusd", label: "PYUSD (PayPal)", voteCount: 84 },
      { id: "other", label: "Something we haven't seen yet", voteCount: 156 },
    ],
    expiresAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
    publishedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "poll-payfi",
    question: "Where will the biggest stablecoin growth happen in 2026?",
    options: [
      { id: "remittance", label: "Remittance corridors", voteCount: 312 },
      { id: "merchant", label: "Merchant settlement", voteCount: 211 },
      { id: "yield", label: "Yield-bearing stablecoins", voteCount: 287 },
      { id: "rwa", label: "Real-world asset backing", voteCount: 169 },
    ],
    expiresAt: new Date(Date.now() + 13 * 24 * 60 * 60 * 1000).toISOString(),
    publishedAt: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(),
  },
];

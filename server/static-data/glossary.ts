/**
 * STATIC GLOSSARY TERMS
 * ----------------------
 * No database needed. To add a new term, copy the template below and fill in the fields.
 *
 * FIELDS:
 *   id           – unique number (increment from last)
 *   term         – display name, e.g. "Stablecoin"
 *   slug         – URL-safe identifier, e.g. "stablecoin" (must be unique)
 *   category     – one of: "Stablecoins" | "FX and Trading" | "Currency" | "Payments" | "Blockchain" | "Regulatory"
 *   definition   – 1-2 sentence core definition shown as a featured snippet
 *   fullContent  – complete markdown content (can be long)
 *   relatedTerms – JSON string array of related slugs, e.g. '["cbdc","pegged-currency"]'  or null
 *   faqData      – array of { question, answer } objects, or null
 */

export type StaticGlossaryTerm = {
  id: number;
  term: string;
  slug: string;
  category: string;
  definition: string;
  fullContent: string;
  relatedTerms: string | null;
  faqData: { question: string; answer: string }[] | null;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
};

// ─── ADD GLOSSARY TERMS BELOW ─────────────────────────────────────────────────

export const staticGlossaryTerms: StaticGlossaryTerm[] = [
  // TEMPLATE – copy, fill in, and remove this comment block:
  // {
  //   id: 1,
  //   term: "Stablecoin",
  //   slug: "stablecoin",
  //   category: "Stablecoins",
  //   definition: "A cryptocurrency designed to maintain a stable value, typically pegged to a fiat currency like the US dollar.",
  //   fullContent: `## What is a Stablecoin?\n\nA stablecoin is a type of cryptocurrency...`,
  //   relatedTerms: '["cbdc","pegged-currency"]',
  //   faqData: [
  //     { question: "Are stablecoins safe?", answer: "It depends on the issuer and backing..." },
  //   ],
  //   viewCount: 0,
  //   createdAt: new Date("2026-02-18"),
  //   updatedAt: new Date("2026-02-18"),
  // },
];

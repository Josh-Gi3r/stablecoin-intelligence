/**
 * Unified type exports
 * Import shared types from this single entry point.
 * Uses Drizzle inferred types — no Prisma dependency.
 */

export type {
  User,
  Article,
  GlossaryTerm,
  KnowledgeArticle,
  PublicStablecoin,
} from "../drizzle/schema";

// Waitlist type (not exported from schema directly)
export type Waitlist = {
  id: number;
  email: string;
  name: string;
  stablecoinChoice: string | null;
  telegram: string | null;
  pageSource: string;
  createdAt: Date;
};

export * from "./_core/errors";

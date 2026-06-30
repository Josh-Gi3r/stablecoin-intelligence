/**
 * Batch script: Generate faqData for glossary terms missing it.
 * Run with: npx tsx server/scripts/generate-glossary-faq.ts
 *
 * Uses the same invokeLLM helper as the rest of the server.
 * Processes one term at a time, writes to DB, then moves to the next.
 */

import { invokeLLM } from "../_core/llm";
import { getDb } from "../db";
import { glossaryTerms } from "../../drizzle/schema";
import { isNull, eq } from "drizzle-orm";

interface FaqItem {
  question: string;
  answer: string;
}

async function generateFaqForTerm(
  term: string,
  definition: string,
  category: string
): Promise<FaqItem[]> {
  const prompt = `You are an expert in financial terminology and stablecoins. Generate exactly 4 FAQ items for the following glossary term.

Term: "${term}"
Category: "${category}"
Definition: "${definition}"

Rules:
1. Questions must be natural search queries a person would type into Google (e.g. "What is ${term}?", "How does ${term} work?")
2. Answers must be self-contained — readable without any other context, as Google displays them standalone in search results
3. Answers should be 1-3 sentences, factual, and include specific details where relevant
4. Cover: what it is, how it works, why it matters, and one practical example or use case
5. Do NOT start questions with "What does this article say" or similar meta-phrasing

Return ONLY a valid JSON array with this exact structure:
[
  { "question": "...", "answer": "..." },
  { "question": "...", "answer": "..." },
  { "question": "...", "answer": "..." },
  { "question": "...", "answer": "..." }
]`;

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content:
          "You are a financial terminology expert. Return only valid JSON arrays, no markdown, no explanation.",
      },
      { role: "user", content: prompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "faq_items",
        strict: true,
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              question: { type: "string" },
              answer: { type: "string" },
            },
            required: ["question", "answer"],
            additionalProperties: false,
          },
        },
      },
    },
  });

  const content = response?.choices?.[0]?.message?.content as string | undefined;
  if (!content) throw new Error("Empty LLM response");

  const parsed = JSON.parse(content);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Invalid FAQ format returned");
  }
  return parsed.slice(0, 5);
}

async function main() {
  const db = getDb();
  if (!db) {
    // Wait for DB to initialize (it's lazy)
    await new Promise((r) => setTimeout(r, 2000));
  }

  const d = getDb();
  if (!d) {
    console.error("❌ Database not available");
    process.exit(1);
  }

  // Fetch all glossary terms missing faqData
  const missing = await d
    .select({
      id: glossaryTerms.id,
      term: glossaryTerms.term,
      definition: glossaryTerms.definition,
      category: glossaryTerms.category,
    })
    .from(glossaryTerms)
    .where(isNull(glossaryTerms.faqData));

  console.log(`\n📋 Found ${missing.length} glossary terms missing faqData\n`);

  let success = 0;
  let failed = 0;

  for (let i = 0; i < missing.length; i++) {
    const item = missing[i];
    const progress = `[${i + 1}/${missing.length}]`;

    try {
      console.log(`${progress} Generating FAQ for: "${item.term}"...`);

      const faqData = await generateFaqForTerm(
        item.term,
        item.definition || item.term,
        item.category || "Finance"
      );

      await d
        .update(glossaryTerms)
        .set({ faqData: JSON.stringify(faqData) })
        .where(eq(glossaryTerms.id, item.id));

      console.log(`  ✅ Done — ${faqData.length} Q&A pairs written`);
      success++;

      // Small delay to avoid rate limiting
      if (i < missing.length - 1) {
        await new Promise((r) => setTimeout(r, 300));
      }
    } catch (err) {
      console.error(`  ❌ Failed: ${(err as Error).message}`);
      failed++;
    }
  }

  console.log(`\n✅ Complete: ${success} succeeded, ${failed} failed`);
  process.exit(0);
}

main();

/**
 * Batch script: Generate faqData for news articles missing it.
 * Run with: npx tsx server/scripts/generate-articles-faq.ts
 */

import { invokeLLM } from "../_core/llm";
import { getDb } from "../db";
import { articles } from "../../drizzle/schema";
import { isNull, eq, sql } from "drizzle-orm";

interface FaqItem {
  question: string;
  answer: string;
}

async function generateFaqForArticle(
  title: string,
  excerpt: string,
  category: string
): Promise<FaqItem[]> {
  const prompt = `You are a financial journalist writing FAQ content for a stablecoin news article.

Article Title: "${title}"
Category: "${category}"
Summary: "${excerpt}"

Generate exactly 4 FAQ items that readers might search for after reading this article.

Rules:
1. Questions must be natural search queries (e.g. "What did [company] announce?", "How does [event] affect stablecoins?")
2. Answers must be self-contained — 1-3 sentences, factual, based on the title and summary provided
3. Cover: what happened, why it matters, who is affected, and what happens next
4. Do NOT use meta-phrasing like "According to this article..."

Return ONLY a valid JSON array:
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
          "You are a financial news expert. Return only valid JSON arrays, no markdown, no explanation.",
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
  await new Promise((r) => setTimeout(r, 2000));
  const db = getDb();
  if (!db) {
    console.error("❌ Database not available");
    process.exit(1);
  }

  // Fetch all articles missing faqData
  const missing = await db.execute(sql`
    SELECT id, title, excerpt, category 
    FROM articles 
    WHERE "faqData" IS NULL AND status = 'published'
    ORDER BY "publishedAt" DESC
  `);

  const rows = (missing as unknown) as Array<{ id: number; title: string; excerpt: string; category: string }>;
  console.log(`\n📋 Found ${rows.length} articles missing faqData\n`);

  let success = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const item = rows[i];
    const progress = `[${i + 1}/${rows.length}]`;

    try {
      console.log(`${progress} Generating FAQ for: "${item.title.slice(0, 60)}..."` );

      const faqData = await generateFaqForArticle(
        item.title,
        item.excerpt || item.title,
        item.category || "News"
      );

      await db.execute(sql`
        UPDATE articles 
        SET "faqData" = ${JSON.stringify(faqData)}::jsonb
        WHERE id = ${item.id}
      `);

      console.log(`  ✅ Done — ${faqData.length} Q&A pairs written`);
      success++;

      // Small delay to avoid rate limiting
      if (i < rows.length - 1) {
        await new Promise((r) => setTimeout(r, 400));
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

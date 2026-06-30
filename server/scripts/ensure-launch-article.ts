/**
 * One-time boot publish for a sample launch article.
 *
 * Runs on server boot using the server's own DB connection (POSTGRES_URL is in
 * the runtime env — no external secret needed). Idempotent: inserts the article
 * only if its slug is missing; after that every boot is a no-op SELECT.
 *
 * Safe to remove once the row exists. Wrapped so it can never block startup.
 *
 * Replace the SLUG, title, and CONTENT below with your own launch article.
 */
import postgres from "postgres";

const SLUG = "sample-launch-article";

const CONTENT = `**Stablecoin Intelligence** is now live — tracking over 570 stablecoins in real time, with breaking news, deep research, and market analysis across stablecoins, digital assets, neobanks, and the future of payments.

## What we cover

- **Real-time market data** — prices, market caps, 24h volume, peg deviation, and sparklines for 570+ stablecoins across all major chains and jurisdictions.
- **Breaking news and analysis** — original research and editorial coverage of regulation (GENIUS Act, MiCA, DORA), institutional adoption, cross-border payments infrastructure, and macroeconomic trends.
- **Safety scores** — an independent, pay-blind stablecoin safety grading system covering reserve backing, regulatory status, peg stability, and on-chain transparency.
- **FX corridors** — live rate data for stablecoin-denominated cross-border payments across Southeast Asia, Latin America, Europe, and beyond.

## Who it's for

Stablecoin Intelligence is built for traders, institutions, developers, and researchers who need accurate, timely intelligence on the global stablecoin market — not aggregated headlines, but real market data and expert analysis.

## Get started

Explore the directory at [example.com/stablecoins](https://example.com/stablecoins), read the latest research in [News](https://example.com/news), or check individual coin safety grades and reserve data on any coin's detail page.

For press inquiries, data partnerships, or institutional access: [contact@example.com](mailto:contact@example.com)`;

export async function ensureLaunchArticle(): Promise<void> {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) {
    console.warn("[launch-article] POSTGRES_URL not set — skipping");
    return;
  }
  const sql = postgres(url, {
    ssl: { rejectUnauthorized: false },
    max: 1,
    idle_timeout: 10,
    connect_timeout: 10,
    onnotice: () => {},
  });
  try {
    const existing = await sql`SELECT id FROM articles WHERE slug = ${SLUG} LIMIT 1`;
    if (existing.length > 0) {
      return;
    }
    await sql`
      INSERT INTO articles (
        title, slug, content, excerpt, category, author,
        "publishedAt", featured, status, image, source, "readTime",
        "viewCount", "likeCount"
      ) VALUES (
        ${"Stablecoin Intelligence is live: real-time data for 570+ stablecoins"},
        ${SLUG},
        ${CONTENT},
        ${"Stablecoin Intelligence is now live — tracking over 570 stablecoins in real time with breaking news, safety scores, and market analysis."},
        ${"PRODUCT"}, ${"Stablecoin Intelligence"},
        ${new Date("2026-01-01T12:00:00.000Z")}, ${0}, ${"published"},
        ${null}, ${"Platform"}, ${"3 min read"},
        0, 0
      )
    `;
    console.log("[launch-article] published sample launch article");
  } catch (err) {
    console.warn("[launch-article] failed (non-fatal):", err);
  } finally {
    await sql.end();
  }
}

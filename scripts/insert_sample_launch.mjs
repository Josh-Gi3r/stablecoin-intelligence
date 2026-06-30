/**
 * insert_sample_launch.mjs — publish a sample launch article.
 *
 * Usage:
 *   POSTGRES_URL=... node scripts/insert_sample_launch.mjs --dry-run   # preview, no write
 *   POSTGRES_URL=... node scripts/insert_sample_launch.mjs             # publish
 *
 * Idempotent: upserts by slug (insert if new, update if the slug already exists).
 *
 * Replace the article object below with your own launch content.
 */
import postgres from 'postgres';

const DRY_RUN = process.argv.includes('--dry-run');
const POSTGRES_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!POSTGRES_URL) { console.error('POSTGRES_URL (or DATABASE_URL) not set'); process.exit(1); }
const sql = postgres(POSTGRES_URL, { ssl: 'require' });

const article = {
  title: "Stablecoin Intelligence is live: real-time data for 570+ stablecoins",
  slug: 'sample-launch-article',
  excerpt:
    "Stablecoin Intelligence is now live — tracking over 570 stablecoins in real time with breaking news, safety scores, and market analysis.",
  category: 'PRODUCT',
  author: 'Stablecoin Intelligence',
  source: 'Platform',
  publishedAt: '2026-01-01T12:00:00.000Z',
  image: null,
  featured: 0,
  status: 'published',
  readTime: '3 min read',
  content: `**Stablecoin Intelligence** is now live — tracking over 570 stablecoins in real time, with breaking news, deep research, and market analysis across stablecoins, digital assets, neobanks, and the future of payments.

## What we cover

- **Real-time market data** — prices, market caps, 24h volume, peg deviation, and sparklines for 570+ stablecoins across all major chains and jurisdictions.
- **Breaking news and analysis** — original research and editorial coverage of regulation (GENIUS Act, MiCA, DORA), institutional adoption, cross-border payments infrastructure, and macroeconomic trends.
- **Safety scores** — an independent, pay-blind stablecoin safety grading system covering reserve backing, regulatory status, peg stability, and on-chain transparency.
- **FX corridors** — live rate data for stablecoin-denominated cross-border payments across Southeast Asia, Latin America, Europe, and beyond.

## Who it's for

Stablecoin Intelligence is built for traders, institutions, developers, and researchers who need accurate, timely intelligence on the global stablecoin market — not aggregated headlines, but real market data and expert analysis.

## Get started

Explore the directory at [example.com/stablecoins](https://example.com/stablecoins), read the latest research in [News](https://example.com/news), or check individual coin safety grades and reserve data on any coin's detail page.

For press inquiries, data partnerships, or institutional access: [contact@example.com](mailto:contact@example.com)`,
};

async function main() {
  console.log(`=== insert_sample_launch ${DRY_RUN ? '(DRY RUN)' : ''} ===`);
  const a = article;
  console.log(`  title:    ${a.title}`);
  console.log(`  slug:     ${a.slug}`);
  console.log(`  category: ${a.category} | author: ${a.author} | featured: ${a.featured}`);
  console.log(`  content:  ${a.content.length} chars markdown`);

  const existing = await sql`SELECT id FROM articles WHERE slug = ${a.slug} LIMIT 1`;

  if (existing.length > 0) {
    console.log(`  slug exists (id=${existing[0].id}) → UPDATE`);
    if (!DRY_RUN) {
      await sql`
        UPDATE articles SET
          title=${a.title}, content=${a.content}, excerpt=${a.excerpt},
          category=${a.category}, author=${a.author}, "publishedAt"=${new Date(a.publishedAt)},
          featured=${a.featured}, status=${a.status}, image=${a.image},
          source=${a.source}, "readTime"=${a.readTime}, "updatedAt"=now()
        WHERE id=${existing[0].id}
      `;
    }
  } else {
    console.log('  new slug → INSERT');
    if (!DRY_RUN) {
      await sql`
        INSERT INTO articles (
          title, slug, content, excerpt, category, author,
          "publishedAt", featured, status, image, source, "readTime",
          "viewCount", "likeCount"
        ) VALUES (
          ${a.title}, ${a.slug}, ${a.content}, ${a.excerpt}, ${a.category}, ${a.author},
          ${new Date(a.publishedAt)}, ${a.featured}, ${a.status}, ${a.image}, ${a.source}, ${a.readTime},
          0, 0
        )
      `;
    }
  }
  console.log(`\n${DRY_RUN ? 'DRY RUN complete — nothing written.' : 'Published.'} URL: https://example.com/news/${a.slug}`);
  await sql.end();
}
main().catch(async (e) => { console.error(e); await sql.end(); process.exit(1); });

import pg from "pg";
const { Client } = pg;

// Map of article slugs to their new webdev storage image paths
const imageUpdates = [
  {
    slug: "clarity-act-clears-senate-banking-committee-markup-as-stablecoin-yield-compromise-holds",
    image: "/manus-storage/batch27_01_clarity_act_markup_493b1876.png",
  },
  {
    slug: "xi-trump-summit-day-1-trade-progress-taiwan-warning-and-the-yuan-stablecoin-subt",
    image: "/manus-storage/batch27_02_xi_trump_summit_c807fd96.png",
  },
  {
    slug: "circle-launches-agent-stack-and-closes-222m-arc-token-sale-at-3b-valuation",
    image: "/manus-storage/batch27_03_circle_agent_stack_5c8c1d1c.png",
  },
  {
    slug: "circle-q1-2026-usdc-volume-hits-215-trillion-as-revenue-reaches-694-million",
    image: "/manus-storage/batch27_04_circle_q1_earnings_ce57ab12.png",
  },
  {
    slug: "tokenization-goes-mainstream-as-broadridge-and-nasdaq-signal-mass-adoption",
    image: "/manus-storage/batch27_05_dtcc_tokenization_783b0583.png",
  },
  {
    slug: "blackrock-files-for-two-tokenized-funds-on-ethereum-erc-20",
    image: "/manus-storage/batch27_06_blackrock_tokenized_b727a55c.png",
  },
  {
    slug: "x402-adds-batched-settlement-hits-100m-q1-milestone-as-aws-comes-online",
    image: "/manus-storage/batch27_07_x402_batched_13dddea5.png",
  },
  {
    slug: "wise-begins-nasdaq-trading-may-11-the-cross-border-fintech-re-rating-test",
    image: "/manus-storage/batch27_08_reserve_cap_fight_1d161b22.png",
  },
  {
    slug: "tokenized-gold-q1-2026-volume-already-exceeds-full-year-2025-total",
    image: "/manus-storage/batch27_09_tokenized_gold_0fad8585.png",
  },
  {
    slug: "korea-gold-exchange-to-launch-k-gold-and-k-silver-tokens-first-tokenized-silver-globally",
    image: "/manus-storage/batch27_10_korea_kgold_eee35708.png",
  },
  {
    slug: "redotpay-plugs-7m-users-into-tempos-machine-payments-protocol-for-ai-agentic-payments",
    image: "/manus-storage/batch27_11_redotpay_tempo_15f3c442.png",
  },
];

const client = new Client({ connectionString: process.env.POSTGRES_URL });

async function main() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  let updated = 0;
  for (const { slug, image } of imageUpdates) {
    const result = await client.query(
      `UPDATE articles SET image = $1 WHERE slug LIKE $2 RETURNING id, title, image`,
      [image, `${slug}%`]
    );
    if (result.rows.length > 0) {
      console.log(`✓ Updated: ${result.rows[0].title.substring(0, 60)}`);
      console.log(`  → ${image}`);
      updated++;
    } else {
      console.log(`✗ NOT FOUND: ${slug}`);
    }
  }

  console.log(`\nUpdated ${updated}/${imageUpdates.length} articles`);

  // Verify the featured articles
  const featured = await client.query(
    `SELECT title, image, featured FROM articles WHERE featured > 0 ORDER BY featured DESC`
  );
  console.log("\nFeatured articles after update:");
  for (const row of featured.rows) {
    console.log(`  [${row.featured}] ${row.title.substring(0, 50)}`);
    console.log(`      ${row.image}`);
  }

  await client.end();
}

main().catch(console.error);

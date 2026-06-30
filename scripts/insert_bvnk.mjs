import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
dotenv.config({ path: '/home/ubuntu/stablecoinintel/.env' });
const { default: postgres } = await import('/home/ubuntu/stablecoinintel/node_modules/postgres/src/index.js');
const sql = postgres(process.env.POSTGRES_URL, { ssl: 'require' });

const CDN_URL = 'https://d2xsxph8kpxj0f.cloudfront.net/310519663196404015/dt6gQdXJ7uEHyk7gnNAv9H/batch17_03_mastercard_bvnk_acquisition_3c50ee7d.png';

// Drop Gibson Dunn from featured (3rd slot freed up)
await sql`UPDATE articles SET featured = 0 WHERE slug = 'gibson-dunn-releases-comprehensive-cross-border-guide-to-global-stablecoin-regul'`;
console.log('Gibson Dunn demoted');

// HSBC stays at 2026-03-17 (now 2nd), Mastercard Partner stays at 2026-03-16 (now 3rd)
// New BVNK article gets 2026-03-18 (1st/main)

const slug = 'mastercard-to-acquire-stablecoin-payments-firm-bvnk-for-up-to-18-billion';
const existing = await sql`SELECT id FROM articles WHERE slug = ${slug}`;

if (existing.length > 0) {
  await sql`UPDATE articles SET featured = 1, "publishedAt" = '2026-03-18T10:00:00.000Z', image = ${CDN_URL} WHERE slug = ${slug}`;
  console.log('BVNK article updated as main featured');
} else {
  const content = `**Mastercard (NYSE: MA)** signed a definitive agreement on Tuesday to acquire **BVNK**, a London-based stablecoin payments infrastructure company, for **up to $1.8 billion** in a deal that represents the largest acquisition of a stablecoin firm by a traditional payments network. The transaction, announced March 17, 2026, includes a base cash payment plus **$300 million in contingent payments** tied to performance milestones, and is expected to close before the end of the year pending regulatory approval.

### The Strategic Calculus

Mastercard's **Chief Product Officer Jorn Lambert** framed the acquisition as a buy-versus-build decision driven by urgency. BVNK, founded in 2021, spent years assembling the regulatory licenses and technical infrastructure required to operate stablecoin payment rails across **130 countries and all major blockchain networks**.

> "BVNK has spent seven years building not just the technology but also securing licenses across regions. Replicating that in-house would take considerable time. Acquiring BVNK lets us enter the market much more quickly."
> - Jorn Lambert, Chief Product Officer, Mastercard

The deal plugs directly into Mastercard's existing **Move platform** for cross-border payments. BVNK's orchestration layer offers **24/7 programmable stablecoin settlement** as a chain-agnostic alternative, capable of sending, receiving, converting, and settling stablecoins across multiple blockchain networks in real time.

### Inside BVNK

BVNK built its business as a bridge between fiat currencies and stablecoins for enterprise clients. Its customer roster includes **Worldpay**, **Deel**, and **Flywire**. The company raised a **$50 million Series B** in December 2024 at a valuation of **$750 million**, with **Coinbase Ventures** serving as a lead investor.

Before acquisition talks began, BVNK was processing **billions of dollars per month** in stablecoin transaction volumes. The broader digital currency payments market reached at least **$350 billion in total volume during 2025**, with projections pointing toward **$500 billion per month** as institutional adoption accelerates.

### The Coinbase Backstory

In October 2025, **Coinbase (NASDAQ: COIN)** entered late-stage talks to acquire BVNK for approximately **$2 billion**. That deal collapsed on November 11, 2025. Coinbase cited due diligence issues, market fluctuations, and evolving internal priorities.

Mastercard moved in during the months that followed, finalizing terms between November 2025 and March 2026. The resulting price tag of up to $1.8 billion represents a **$200 million discount** to what Coinbase had offered just months earlier.

### A Pattern Emerges

The BVNK acquisition follows the same playbook that **Visa** employed when it acquired **Stripe's stablecoin infrastructure unit Bridge**. Mastercard was also reportedly **in simultaneous talks to acquire Zerohash** for between **$1.5 billion and $2 billion**, suggesting an aggressive multi-front acquisition strategy aimed at owning the stablecoin settlement stack.

The passage and signing of the **GENIUS Act** in the United States has provided regulatory clarity that analysts say has unlocked M&A appetite across the traditional payments sector. With stablecoin transaction volumes on track to surpass $500 billion per month, the infrastructure layer that processes, converts, and settles those flows has become the strategic prize.

The deal also complements Mastercard's recently announced **Crypto Partner Program**, which onboarded more than **85 cryptocurrency firms** into the card network's ecosystem. Analysts at **William Blair** called the acquisition "strategically sound." At less than 0.4% of Mastercard's $453 billion market capitalization, the deal is financially immaterial but strategically transformative.`;

  const excerpt = 'Mastercard signed a definitive agreement on March 17 to acquire BVNK, a UK-based stablecoin infrastructure company, for up to $1.8 billion, marking the largest acquisition of a stablecoin payments firm by a traditional card network.';

  await sql`
    INSERT INTO articles (
      title, slug, content, excerpt, category, author,
      "publishedAt", featured, status, image, source,
      "readTime", layout, "viewCount", "likeCount", "commentCount",
      "createdAt", "updatedAt"
    ) VALUES (
      ${'Mastercard to Acquire Stablecoin Payments Firm BVNK for Up to $1.8 Billion'},
      ${slug},
      ${content},
      ${excerpt},
      ${'CORPORATE NEWS'},
      ${'Stablecoin Intelligence Editorial Team'},
      ${'2026-03-18T10:00:00.000Z'},
      ${1},
      ${'published'},
      ${CDN_URL},
      ${'https://investor.mastercard.com/investor-news/investor-news-details/2026/Mastercard-to-Acquire-BVNK-to-Connect-On-Chain-Payments'},
      ${'5 min read'},
      ${'standard'},
      ${0}, ${0}, ${0},
      ${new Date()}, ${new Date()}
    )
  `;
  console.log('BVNK article inserted as new main featured');
}

// Verify
const rows = await sql`SELECT title, "publishedAt" FROM articles WHERE featured = 1 ORDER BY "publishedAt" DESC`;
console.log('\n=== FEATURED ARTICLES (after rotation) ===');
for (const r of rows) {
  console.log(`[${new Date(r.publishedAt).toISOString().slice(0,10)}] ${r.title}`);
}

await sql.end();

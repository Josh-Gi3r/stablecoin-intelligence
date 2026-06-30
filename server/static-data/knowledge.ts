/**
 * STATIC KNOWLEDGE ARTICLES (Databank + Research)
 * -------------------------------------------------
 * No database needed. To add a new article, copy the relevant template below.
 *
 * FIELDS:
 *   id             – unique number (increment from last)
 *   title          – article title
 *   slug           – URL-safe identifier (must be unique)
 *   type           – "guide" | "comparison" | "tutorial"
 *   contentType    – "databank" (reference/guides) | "research" (reports)
 *   category       – topic area, e.g. "Stablecoins", "FX", "Payments"
 *   publishDate    – ISO date string for research reports, or null
 *   reportType     – "monthly" | "quarterly" | "annual" | "special" | null (research only)
 *   content        – full markdown content
 *   excerpt        – short summary (~160 chars)
 *   author         – author display name
 *   publishedAt    – publish timestamp, or null for draft
 *   status         – "published" | "draft" | "archived"
 *   readTime       – e.g. "5 min read", or null
 *   faqData        – array of { question, answer }, or null
 *   relatedArticles– array of related slugs, or null
 */

export type StaticKnowledgeArticle = {
  id: number;
  title: string;
  slug: string;
  type: "guide" | "comparison" | "tutorial";
  contentType: "databank" | "research";
  category: string;
  publishDate: string | null;
  reportType: "monthly" | "quarterly" | "annual" | "special" | null;
  content: string;
  excerpt: string;
  author: string;
  publishedAt: Date | null;
  status: "published" | "draft" | "archived";
  viewCount: number;
  readTime: string | null;
  faqData: { question: string; answer: string }[] | null;
  relatedArticles: string[] | null;
  createdAt: Date;
  updatedAt: Date;
};

// ─── ADD DATABANK ARTICLES BELOW ──────────────────────────────────────────────
// (contentType: "databank" — reference guides, comparisons, tutorials)

// ─── ADD RESEARCH REPORTS BELOW ───────────────────────────────────────────────
// (contentType: "research" — monthly/quarterly/annual reports)

export const staticKnowledgeArticles: StaticKnowledgeArticle[] = [
  // DATABANK TEMPLATE:
  // {
  //   id: 1,
  //   title: "How Stablecoins Work",
  //   slug: "how-stablecoins-work",
  //   type: "guide",
  //   contentType: "databank",
  //   category: "Stablecoins",
  //   publishDate: null,
  //   reportType: null,
  //   content: `## How Stablecoins Work\n\nStablecoins maintain their peg through...`,
  //   excerpt: "A practical guide to understanding how stablecoins maintain their value.",
  //   author: "Stablecoin Intelligence Team",
  //   publishedAt: new Date("2026-02-18"),
  //   status: "published",
  //   viewCount: 0,
  //   readTime: "6 min read",
  //   faqData: null,
  //   relatedArticles: null,
  //   createdAt: new Date("2026-02-18"),
  //   updatedAt: new Date("2026-02-18"),
  // },

  // RESEARCH REPORT TEMPLATE:
  // {
  //   id: 2,
  //   title: "Stablecoin Market Report Q1 2026",
  //   slug: "stablecoin-market-report-q1-2026",
  //   type: "guide",
  //   contentType: "research",
  //   category: "Markets",
  //   publishDate: "2026-03-31",
  //   reportType: "quarterly",
  //   content: `## Q1 2026 Stablecoin Market Report\n\nThis quarter saw...`,
  //   excerpt: "Quarterly analysis of stablecoin market trends, volumes, and key developments.",
  //   author: "Stablecoin Intelligence Research",
  //   publishedAt: new Date("2026-04-01"),
  //   status: "published",
  //   viewCount: 0,
  //   readTime: "12 min read",
  //   faqData: null,
  //   relatedArticles: null,
  //   createdAt: new Date("2026-04-01"),
  //   updatedAt: new Date("2026-04-01"),
  // },

  // ─── SEA Regulator Series (Phase I, May 2026) ───────────────────────────────
  {
    id: 1001,
    title: "BSP & Philippines Stablecoin Regulation: VASP Licensing for 2026",
    slug: "bsp-stablecoin-regulation",
    type: "guide",
    contentType: "databank",
    category: "Regulatory",
    publishDate: "2026-05-12",
    reportType: null,
    content: `## TL;DR

The **Bangko Sentral ng Pilipinas (BSP)** regulates stablecoins in the Philippines under its Virtual Asset Service Provider (VASP) framework, codified in **BSP Circular 1108**. PHPC, issued by Coins.ph, became the first peso-pegged stablecoin to win a BSP pilot license. USD stablecoins like USDT and USDC are not BSP-issued, but they may be offered to Filipino users only through BSP-licensed VASPs. This briefing covers the licensing pathway, capital requirements, AML/CFT obligations, and what issuers, businesses, and developers need to know before operating in the Philippines.

## The regulatory framework

BSP Circular 1108 (2021), supplemented by BSP Memorandum M-2022-035 and later guidance, defines a **Virtual Asset Service Provider** as any entity that, as a business:

- Exchanges virtual assets for fiat or other virtual assets
- Transfers virtual assets between persons
- Safekeeps or administers virtual assets on behalf of others
- Participates in or provides financial services related to virtual asset issuance

Stablecoin issuance falls squarely inside this definition. The BSP also runs a **regulatory sandbox** for novel use cases — PHPC was admitted to this sandbox before progressing to a full pilot license.

The Philippines is also a member of the **FATF**, so its stablecoin rules incorporate the FATF Travel Rule (transfers above PHP 50,000 require originator and beneficiary information).

## Who is licensed today

As of 2026, the BSP-licensed VASP roster includes:

- **Coins.ph** — issuer of PHPC, full VASP license
- **PDAX** — Philippine Digital Asset Exchange
- **Maya Philippines** — neobank with VASP add-on
- **Betur (PDAX subsidiary)**
- **Topjuan**
- Several smaller exchanges and OTC desks

The full, current list is published at [bsp.gov.ph](https://www.bsp.gov.ph) under the "List of BSFIs with VASP licenses" page.

## For stablecoin issuers

To launch a peso-pegged or other stablecoin in the Philippines, an applicant must:

1. **Capital**: maintain minimum paid-up capital of **PHP 50,000,000** (approximately USD 850,000)
2. **Reserves**: hold 1:1 reserves in segregated accounts at BSP-supervised banks
3. **AML/CFT**: implement a full Anti-Money-Laundering and Counter-Financing-of-Terrorism programme, including customer due diligence, beneficial-ownership identification, sanctions screening, and suspicious-transaction reporting to AMLC
4. **Governance**: appoint a fit-and-proper board, including a Chief Compliance Officer and a Money-Laundering Reporting Officer
5. **IT and cyber**: meet BSP Circular 982 cybersecurity expectations, including penetration testing and incident reporting
6. **Audit and attestation**: publish monthly reserve attestations from a Philippine-licensed accounting firm
7. **Redemption**: guarantee 1:1 redemption within a defined window (typically T+1 to T+3)

The BSP encourages applicants to enter the **sandbox** first. Sandbox approval is faster and gives the issuer space to refine operations before applying for a full license.

## For businesses

Businesses can hold and use stablecoins acquired through BSP-licensed VASPs. The peso remains the only legal tender, so a merchant is never **obliged** to accept stablecoins — but accepting them is permitted by mutual agreement. Tax treatment: PHP-pegged tokens are treated as functionally equivalent to peso for VAT purposes when accepted at par for goods and services; USD stablecoins are treated as a foreign currency asset and may trigger FX gain or loss.

## For developers and integrators

Developers building remittance, payments, or DeFi products that touch Philippine users should:

- Integrate only with BSP-licensed VASPs for fiat on/off-ramps
- Implement the FATF Travel Rule for transfers above PHP 50,000
- Geo-fence retail offerings until a partner VASP is engaged
- Treat the Philippines as a **higher-risk corridor** for cross-border KYC due to volume of OFW remittance traffic

## OFW remittance corridors

The US → Philippines, UAE → Philippines, and Singapore → Philippines remittance corridors together receive over USD 40B per year. On-chain stablecoin volume in these corridors has grown roughly **3x per year since 2023**, with most settlement occurring in USDT or USDC and being converted to PHP through Coins.ph, PDAX, or Maya at the receiving end. The BSP has explicitly identified this corridor activity as a positive use case for the VASP framework.

## What to watch in 2026

- **Full PHPC retail launch** — graduation from pilot to general availability
- **MUFG–Coins.ph stablecoin tie-up** for B2B settlement
- **BSP Circular 1108 amendment** expected mid-2026, raising minimum capital requirements
- **Multi-currency stablecoin licensing** — the BSP has signalled it may approve USD-pegged issuance from a Philippine-domiciled issuer in 2026

## Where to learn more

- BSP Circular 1108: [bsp.gov.ph/Regulations/Issuances/2021/1108.pdf](https://www.bsp.gov.ph/Regulations/Issuances/2021/1108.pdf)
- BSP VASP licensee list: [bsp.gov.ph](https://www.bsp.gov.ph)
- See also: our [Philippines stablecoins page](/stablecoins/region/philippines) for live prices.`,
    excerpt: "BSP's VASP framework, PHPC's pilot license, capital requirements, and what issuers and businesses need to know about Philippine stablecoin compliance in 2026.",
    author: "Stablecoin Intelligence Research",
    publishedAt: new Date("2026-05-12"),
    status: "published",
    viewCount: 0,
    readTime: "8 min read",
    faqData: [
      {
        question: "Are stablecoins legal in the Philippines?",
        answer: "Yes. The Bangko Sentral ng Pilipinas (BSP) regulates stablecoins under its Virtual Asset Service Provider framework (BSP Circular 1108). Licensed VASPs can issue, custody, and exchange stablecoins.",
      },
      {
        question: "What is the BSP capital requirement for a stablecoin issuer?",
        answer: "Minimum paid-up capital of PHP 50,000,000 (approximately USD 850,000), plus 1:1 reserves in segregated BSP-supervised bank accounts.",
      },
      {
        question: "Is PHPC backed 1:1 by pesos?",
        answer: "Yes. PHPC is reserved 1:1 with Philippine pesos held in BSP-supervised banks, with monthly attestations from a licensed Philippine accounting firm.",
      },
      {
        question: "Can I use USDT in the Philippines?",
        answer: "Yes, by buying it through a BSP-licensed VASP like Coins.ph, PDAX, or Maya. USDT is not legal tender — merchants are not obligated to accept it.",
      },
    ],
    relatedArticles: [
      "ojk-indonesia-stablecoin-framework",
      "bnm-malaysia-vasp-compliance",
      "sbv-vietnam-digital-assets",
    ],
    createdAt: new Date("2026-05-12"),
    updatedAt: new Date("2026-05-12"),
  },
  {
    id: 1002,
    title: "OJK Indonesia: Stablecoin Operator Framework",
    slug: "ojk-indonesia-stablecoin-framework",
    type: "guide",
    contentType: "databank",
    category: "Regulatory",
    publishDate: "2026-05-12",
    reportType: null,
    content: `## TL;DR

Indonesia transferred digital asset oversight from **Bappebti** (the commodities regulator) to the **Otoritas Jasa Keuangan (OJK)** in January 2025 under OJK Regulation 27/2024. Stablecoins are legal as tradeable digital financial assets but cannot be used as a payment instrument — only Bank Indonesia's rupiah is legal tender. Indonesia is one of Asia's largest crypto markets with over 20M registered users and significant USDT and USDC volume on OJK-licensed exchanges.

## The regulatory framework

The handover from Bappebti to OJK in January 2025 was a structural shift, not just a rebrand. Under the old commodities regime, crypto was treated as a tradeable commodity with relatively light prudential oversight. Under OJK, digital financial assets are treated as a financial-services product, with deeper requirements around governance, risk management, and consumer protection.

**OJK Regulation 27/2024** defines:

- **Digital Financial Asset Operator** — exchanges, custody providers, clearinghouses
- **Digital Financial Asset Issuer** — including stablecoin issuers
- Capital, governance, AML/CFT, and consumer-protection obligations

OJK also coordinates with **Bank Indonesia** on the payment-instrument question and with **PPATK** (the Financial Intelligence Unit) on AML reporting.

## Who is licensed today

As of 2026, OJK-licensed Digital Financial Asset Operators include:

- **Indodax** — largest exchange by volume
- **Tokocrypto** — Binance-affiliated
- **Pintu** — mobile-first retail
- **Reku** — formerly Rekeningku
- **Triv**
- **Upbit Indonesia**

There are roughly 20-25 licensed operators in total. The full list is published at [ojk.go.id](https://www.ojk.go.id).

## For stablecoin issuers

To issue a stablecoin in Indonesia, an applicant must register as a Digital Financial Asset Issuer with OJK and meet:

1. **Capital**: minimum paid-up capital that scales with proposed circulation cap (typically IDR 100B – 1T)
2. **Reserves**: 1:1 reserves held in OJK-supervised banks; segregated from operating funds
3. **AML/CFT**: full PPATK-aligned programme including customer due diligence, sanctions screening, and STR filing
4. **Local incorporation**: must be an Indonesian PT (limited liability company)
5. **Indonesian board**: majority of directors must be Indonesian residents
6. **Audit**: quarterly reserve attestations from an OJK-recognised accounting firm
7. **Reporting**: monthly prudential and operational reports to OJK

IDR-pegged tokens (IDRT, XIDR) currently operate under the prior Bappebti regime grandfathered into OJK supervision; new IDR stablecoin issuance under OJK 27/2024 is in pilot phase as of mid-2026.

## For businesses

Businesses can hold stablecoins but **cannot accept them as payment for goods or services**. Bank Indonesia has consistently treated any payment-token use case as a violation of the rupiah's status as sole legal tender. Cross-border use is permitted only for tradeable-asset purposes (buy / sell / custody) on licensed exchanges.

Tax: as of 2026, Indonesia applies a **0.1% income tax** and **0.11% VAT** on every digital asset transaction, collected by the OJK-licensed exchange at the point of trade.

## For developers and integrators

- Integrate only with OJK-licensed Digital Financial Asset Operators for fiat on/off-ramps
- Geo-fence payment-token use cases (the merchant-payments product line is not permitted)
- Treat Indonesian residents as a regulated user category with mandatory KYC under PPATK rules

## The IDR-pegged stablecoin landscape

**IDRT (Rupiah Token)** and **XIDR** are the two main IDR-pegged stablecoins. Both have reserves held in Indonesian banks and are tradeable on OJK-licensed exchanges. Volumes remain modest relative to USDT — the bulk of Indonesian on-exchange stablecoin volume is denominated in USD.

## What to watch in 2026

- **Full OJK 27/2024 implementing regulations** — secondary guidance expected H2 2026
- **First fully OJK-licensed IDR stablecoin** — pilot phase issuers entering general availability
- **Bank Indonesia Project Garuda** — Indonesia's potential rupiah CBDC, which OJK has indicated would complement rather than displace private stablecoins

## Where to learn more

- OJK Regulation 27/2024: [ojk.go.id](https://www.ojk.go.id)
- See also: our [Indonesia stablecoins page](/stablecoins/region/indonesia) for live prices.`,
    excerpt: "Indonesia's OJK now regulates stablecoins under Regulation 27/2024 after the January 2025 handover from Bappebti. Licensing, capital, tax, and what issuers need to know.",
    author: "Stablecoin Intelligence Research",
    publishedAt: new Date("2026-05-12"),
    status: "published",
    viewCount: 0,
    readTime: "7 min read",
    faqData: [
      {
        question: "Who regulates stablecoins in Indonesia?",
        answer: "The OJK (Otoritas Jasa Keuangan) under Regulation 27/2024, after authority was transferred from Bappebti in January 2025.",
      },
      {
        question: "Are stablecoins legal tender in Indonesia?",
        answer: "No — only Bank Indonesia's rupiah is legal tender. Stablecoins are legal as a tradeable digital financial asset but cannot be used as a payment instrument.",
      },
      {
        question: "What is the tax on stablecoin trades in Indonesia?",
        answer: "0.1% income tax plus 0.11% VAT per transaction, collected by the OJK-licensed exchange at the point of trade.",
      },
      {
        question: "Is there an IDR stablecoin?",
        answer: "IDRT (Rupiah Token) and XIDR are the two main IDR-pegged stablecoins, both with reserves in Indonesian banks and tradeable on OJK-licensed exchanges.",
      },
    ],
    relatedArticles: [
      "bsp-stablecoin-regulation",
      "bnm-malaysia-vasp-compliance",
      "sbv-vietnam-digital-assets",
    ],
    createdAt: new Date("2026-05-12"),
    updatedAt: new Date("2026-05-12"),
  },
  {
    id: 1003,
    title: "BNM Malaysia: VASP and Stablecoin Compliance",
    slug: "bnm-malaysia-vasp-compliance",
    type: "guide",
    contentType: "databank",
    category: "Regulatory",
    publishDate: "2026-05-12",
    reportType: null,
    content: `## TL;DR

Malaysia regulates stablecoins through a **two-regulator split**: the **Securities Commission (SC)** licenses crypto exchanges as Recognised Market Operators (RMOs), while **Bank Negara Malaysia (BNM)** oversees any use of digital tokens for payments under the Financial Services Act. MYR-pegged stablecoins remain limited (MYRC is the principal example) but USD stablecoin volume on Luno Malaysia, Tokenize Xchange, and SINEGY drives significant retail activity. Stablecoins are not legal tender — businesses can accept them but only by mutual agreement.

## The regulatory framework

Malaysia's digital-asset regime sits at the intersection of two statutes:

1. **Capital Markets and Services Act 2007**, administered by the SC — covers digital assets as a securities-like instrument and licenses Recognised Market Operators (RMOs)
2. **Financial Services Act 2013**, administered by BNM — covers any digital token used as a payment instrument or stored-value facility

A stablecoin can fall into either bucket depending on use:

- If traded on an exchange as a digital asset → SC regime
- If used to pay merchants for goods and services → BNM regime
- If used to represent a deposit-like claim → potentially banking-business under the Financial Services Act

BNM has consistently held that **digital tokens including stablecoins are not legal tender** in Malaysia. Merchants are not obliged to accept them.

## Who is licensed today

As of 2026, SC-recognised Market Operators (RMOs) include:

- **Luno Malaysia** — largest by volume, Singapore-rooted
- **Tokenize Xchange** — broad coin coverage
- **SINEGY** — independent local exchange
- **MX Global** — institutional-leaning
- **Hata** — newer mobile-first entrant

Only these five venues (and any subsequent RMO additions) may legally offer stablecoin trading to Malaysian retail users. The full list is published at [sc.com.my](https://www.sc.com.my).

## For stablecoin issuers

A Malaysian-domiciled stablecoin issuer would need to navigate both regulators:

1. **SC engagement**: register the token as a digital asset and obtain RMO listing approval
2. **BNM engagement**: if the token is intended for payments, obtain an electronic-money issuer (EMI) approval under the Financial Services Act
3. **Capital**: BNM EMI minimum paid-up capital is **MYR 5,000,000**; SC RMO requirements are activity-specific
4. **Reserves**: 1:1 fiat reserves at BNM-supervised banks
5. **AML/CFT**: full compliance with BNM's AMLA/AMLAFT 2001 standard, including Travel Rule for transfers above MYR 50,000
6. **Local incorporation**: must be a Malaysian Sdn Bhd

In practice, MYRC and other ringgit-pegged tokens have launched under SC-approved venues without separate BNM EMI licensing — they trade as digital assets rather than function as payment instruments.

## For businesses

Businesses may accept stablecoins **by mutual agreement** but should treat the activity as:

- A foreign-currency or commodity-like transaction (not a payment transaction in the BNM sense)
- Subject to ordinary-income tax if the activity is commercial; not subject to capital-gains tax for individual gains since Malaysia does not levy capital-gains tax on individuals

Always consult **LHDN** (Inland Revenue Board) guidance for the specific facts.

## For developers and integrators

- Integrate only with SC-registered RMOs for fiat on/off-ramps for Malaysian users
- Geo-fence payment-rail products until BNM engagement is complete
- Treat MYR-denominated stablecoin issuance as a dual-regulator question — engage SC and BNM in parallel

## The MYR stablecoin landscape

**MYRC** is the principal MYR-pegged stablecoin trading on Malaysian RMOs. Several local fintechs have explored ringgit-stablecoin issuance but BNM and SC approval for a full retail launch has been limited. USD stablecoins (USDT, USDC) dominate volume by a wide margin.

## What to watch in 2026

- **SC Digital Assets framework refresh** — broader scope for stablecoin listing and disclosure
- **BNM Digital Asset Policy Document** — expected H2 2026, expected to clarify payment-token vs digital-asset classification
- **First fully BNM-EMI-licensed MYR stablecoin** — at least one applicant is reportedly in late-stage review

## Where to learn more

- SC RMO list: [sc.com.my](https://www.sc.com.my)
- BNM Financial Services Act: [bnm.gov.my](https://www.bnm.gov.my)
- See also: our [Malaysia stablecoins page](/stablecoins/region/malaysia) for live prices.`,
    excerpt: "Malaysia's two-regulator stablecoin regime — SC licenses RMOs, BNM oversees payment tokens — and what MYRC and licensed exchanges look like in 2026.",
    author: "Stablecoin Intelligence Research",
    publishedAt: new Date("2026-05-12"),
    status: "published",
    viewCount: 0,
    readTime: "7 min read",
    faqData: [
      {
        question: "Who regulates stablecoins in Malaysia?",
        answer: "The Securities Commission (SC) licenses crypto exchanges as Recognised Market Operators (RMOs). Bank Negara Malaysia (BNM) regulates any digital token used as a payment instrument or stored-value facility.",
      },
      {
        question: "Are stablecoins legal tender in Malaysia?",
        answer: "No. BNM has consistently held that digital tokens including stablecoins are not legal tender. Merchants are not obliged to accept them.",
      },
      {
        question: "Which Malaysian exchanges can list stablecoins?",
        answer: "Luno Malaysia, Tokenize Xchange, SINEGY, MX Global, and Hata are the SC-recognised Market Operators. Only these venues may legally offer stablecoin trading to retail users.",
      },
      {
        question: "Is there a ringgit stablecoin?",
        answer: "MYRC is the principal MYR-pegged stablecoin trading on Malaysian RMOs. Several other ringgit-stablecoin projects are in regulatory review.",
      },
    ],
    relatedArticles: [
      "bsp-stablecoin-regulation",
      "ojk-indonesia-stablecoin-framework",
      "sbv-vietnam-digital-assets",
    ],
    createdAt: new Date("2026-05-12"),
    updatedAt: new Date("2026-05-12"),
  },
  {
    id: 1004,
    title: "SBV Vietnam: Digital Assets Framework",
    slug: "sbv-vietnam-digital-assets",
    type: "guide",
    contentType: "databank",
    category: "Regulatory",
    publishDate: "2026-05-12",
    reportType: null,
    content: `## TL;DR

Vietnam ranks in the global top three for grass-roots crypto adoption, but its regulatory framework is still being finalised. **Resolution 100/NQ-CP (2025)** established a digital-asset pilot framework led by the **State Bank of Vietnam (SBV)**, the Ministry of Finance (MOF), and the Ministry of Information and Communications (MIC). The full **Digital Asset Law** is expected to pass in 2026-2027. Until then, stablecoins occupy a tolerated-but-unregulated zone — legal to hold and trade peer-to-peer, but not legal tender and not permitted as a payment instrument for goods and services.

## The regulatory framework

For most of the past decade, Vietnamese law did not recognise digital assets as a distinct category. The SBV's posture was simple: **crypto is not legal tender**, and using it to pay for goods or services is prohibited under Decree 80/2016/ND-CP on non-cash payments. Holding and peer-to-peer trading were neither explicitly permitted nor prohibited.

**Resolution 100/NQ-CP (2025)** changed the trajectory. It directs the SBV, MOF, and MIC to:

- Define a clear regulatory perimeter for digital assets including stablecoins
- Pilot a licensing framework for digital asset service providers
- Set tax treatment for digital asset gains and transactions
- Coordinate AML/CFT with Vietnam's Financial Intelligence Unit

A formal **Digital Asset Law** is being drafted for National Assembly consideration in **2026-2027**.

## Current de facto rules

Under the pilot framework as it operates today:

- **Holding**: legal
- **Peer-to-peer trading**: legal (widely active on Binance P2P, Remitano, OTC desks)
- **Payment for goods and services**: not permitted; merchants accepting crypto as payment can be fined under Decree 80/2016
- **Cross-border transfer**: a grey area — not banned, but large outflows may trigger AML reporting

There is **no fully VND-pegged stablecoin** in general retail circulation as of 2026. Several projects are reportedly in pilot under the SBV framework but none has reached broad availability.

## For stablecoin issuers

Issuing a stablecoin from a Vietnamese entity is not yet feasible under the existing pilot — the framework is still being built. Foreign issuers offering tokens that Vietnamese users hold or trade peer-to-peer are not directly regulated, but should anticipate:

1. A future licensing regime under the **Digital Asset Law (2026-2027)**
2. AML/CFT obligations aligned with FATF standards (Vietnam is a FATF observer)
3. Tax treatment likely modelled on existing financial-asset rules

## For businesses

Vietnamese businesses **cannot accept stablecoins as payment** for goods or services. They may, however:

- Hold stablecoins as a treasury asset
- Receive stablecoins via cross-border B2B settlement (subject to AML reporting)
- Trade stablecoins peer-to-peer

The **US → Vietnam corridor** for freelancer payments is especially active — many Vietnamese freelancers are paid in USDT by overseas clients and convert to VND through peer-to-peer markets.

## For developers and integrators

- Vietnam is a high-volume retail market with limited licensed on-ramp infrastructure
- Geo-fence payment products until the Digital Asset Law is in force
- Treat Vietnam as a strategically important corridor with regulatory uncertainty — engage early with the SBV's digital asset working group if planning a launch

## Adoption stats

- Over 17 million Vietnamese users have engaged with crypto (Chainalysis, 2024)
- Peer-to-peer USDT volume in the US → Vietnam corridor has grown approximately **5x since 2022**
- Approximately 12% of Vietnamese internet users have held a digital asset

## What to watch in 2026-2027

- **Digital Asset Law draft** released for public consultation H1 2026
- **National Assembly vote** expected H2 2026 or H1 2027
- **First SBV-licensed digital asset service provider** under the pilot framework
- **VND-pegged stablecoin pilot** — at least two projects are in late-stage SBV engagement

## Where to learn more

- SBV: [sbv.gov.vn](https://www.sbv.gov.vn)
- Resolution 100/NQ-CP (2025) — Vietnamese National Government Office
- See also: our [Vietnam stablecoins page](/stablecoins/region/vietnam) for live prices.`,
    excerpt: "Vietnam's SBV-led digital asset pilot framework under Resolution 100/NQ-CP, the 2026-2027 Digital Asset Law, and what to do today as an issuer or business.",
    author: "Stablecoin Intelligence Research",
    publishedAt: new Date("2026-05-12"),
    status: "published",
    viewCount: 0,
    readTime: "7 min read",
    faqData: [
      {
        question: "Are stablecoins legal in Vietnam?",
        answer: "Holding and peer-to-peer trading of stablecoins is legal in Vietnam, but they cannot be used as a payment instrument for goods and services. The SBV is finalising a formal Digital Asset Law for enactment in 2026-2027.",
      },
      {
        question: "Who regulates digital assets in Vietnam?",
        answer: "The State Bank of Vietnam (SBV), the Ministry of Finance (MOF), and the Ministry of Information and Communications (MIC) jointly oversee the pilot framework under Resolution 100/NQ-CP (2025).",
      },
      {
        question: "Is there a Vietnamese dong stablecoin?",
        answer: "No fully VND-pegged stablecoin has launched in broad retail availability as of 2026. Several projects are in SBV pilot engagement.",
      },
      {
        question: "Can businesses accept USDT in Vietnam?",
        answer: "No. Vietnamese businesses cannot legally accept stablecoins as payment for goods or services under Decree 80/2016. They may hold or trade stablecoins peer-to-peer.",
      },
    ],
    relatedArticles: [
      "bsp-stablecoin-regulation",
      "ojk-indonesia-stablecoin-framework",
      "bnm-malaysia-vasp-compliance",
    ],
    createdAt: new Date("2026-05-12"),
    updatedAt: new Date("2026-05-12"),
  },
  {
    id: 1005,
    title: "What the GENIUS Act Means for Stablecoin Issuers",
    slug: "genius-act-stablecoin-impact",
    type: "guide",
    contentType: "databank",
    category: "Regulatory",
    publishDate: "2026-05-12",
    reportType: null,
    content: `## TL;DR

The **GENIUS Act** (Guiding and Establishing National Innovation for U.S. Stablecoins) is the first U.S. federal stablecoin law. Signed in 2025, it establishes a dual federal-state licensing path, mandates 1:1 high-quality liquid asset (HQLA) reserves, requires monthly attestations, and codifies the rule that **payment stablecoins are not securities**. The act has reshaped global stablecoin issuance: every serious issuer with U.S. nexus is now positioning to qualify, and non-U.S. regulators from MAS to MiCA are recalibrating around its standards.

## What the GENIUS Act does

The GENIUS Act creates a federal category of **Permitted Payment Stablecoin Issuer (PPSI)** with these core requirements:

1. **Licensing**: choose either a federal OCC charter or a qualifying state regime that meets the federal floor
2. **Reserves**: 1:1 backing by **HQLA** — cash, demand deposits at insured depositories, short-term Treasuries, repos collateralised by Treasuries
3. **Segregation**: reserves held in bankruptcy-remote, segregated accounts
4. **Attestation**: monthly published attestation from a U.S.-registered public accounting firm; quarterly disclosure
5. **Redemption**: 1:1 redemption at par, T+1 standard
6. **Capital**: risk-based capital and liquidity requirements set by the primary regulator
7. **AML/CFT**: full Bank Secrecy Act compliance — customer identification, OFAC screening, SAR/STR filing
8. **Consumer protection**: prohibits payment-stablecoin yield to retail holders

The act also **codifies that payment stablecoins are not securities** under federal law, ending the regulatory ambiguity that had stalled U.S. issuance for years.

## Who qualifies today

As of 2026, the named PPSI applicants and approved issuers include:

- **Circle (USDC)** — federally chartered
- **Paxos (USDP, PYUSD)** — state-chartered (New York)
- **Ripple (RLUSD)** — state-chartered (New York)
- **First Digital (FDUSD)** — federal application pending
- **Tether (USDT)** — has stated intent but has not filed; PPSI status uncertain

The OCC and the New York DFS are the two most active charterers. Several state regimes (NY, Texas, Wyoming) have updated to qualify.

## What it doesn't do

The GENIUS Act does **not**:

- Cover algorithmic stablecoins — these remain outside the PPSI framework and are de facto unregulated at the federal level
- Cover non-payment stablecoins (yield-bearing tokenised money funds, for example) — those fall under SEC jurisdiction as securities
- Pre-empt foreign issuance — Tether, Circle (EURC), and others can continue to operate offshore, but accessing U.S. distribution requires PPSI status or partnership with a PPSI

## Impact on issuers

**For U.S.-domiciled or U.S.-serving issuers**: PPSI status is now table stakes. The cost is significant — federal capital and operational requirements alone push minimum operating costs into the eight-figure range annually — but the certainty has unlocked institutional flows that were previously gated.

**For offshore issuers**: the choice is binary. Either pursue PPSI status to access U.S. distribution (Tether's reported pathway), or accept being walled off from U.S. on-ramps and institutional partnerships.

**For new entrants**: state charters offer a faster path than federal. New York DFS has the most mature regime; Texas and Wyoming are competitive on speed.

## Impact on global stablecoin policy

The GENIUS Act has become a de facto reference standard for non-U.S. regulators:

- **MAS Singapore** stablecoin framework explicitly cites HQLA standards aligned with PPSI
- **MiCA (EU)** Title III stablecoin rules pre-dated GENIUS but have been recalibrated for comparability
- **BSP Philippines**, **OJK Indonesia**, **HKMA Hong Kong**, and **MAS Singapore** have all updated their attestation and reserve requirements to converge on PPSI-comparable standards

This convergence reduces fragmentation but raises the floor on what it costs to operate a regulated stablecoin globally.

## Impact on yield and DeFi

The GENIUS Act prohibits PPSI issuers from paying yield directly to retail holders. This has accelerated the **tokenised money market fund** (MMF) segment — products like BUIDL, USDY, and BENJI offer dollar-denominated yield through an SEC-registered fund wrapper rather than through a payment stablecoin. The line between "stablecoin" and "tokenised MMF" is now the line between PPSI (no yield) and SEC-registered (yield permitted).

## What to watch in 2026

- **First federal PPSI charter approval under OCC** (Circle expected)
- **Tether PPSI filing** — if and when filed
- **Cross-border equivalence agreements** — U.S.-EU mutual recognition under negotiation
- **Algorithmic stablecoin federal action** — Congress has signalled intent to revisit

## Where to learn more

- GENIUS Act text: [congress.gov](https://www.congress.gov)
- OCC stablecoin guidance: [occ.treas.gov](https://www.occ.treas.gov)`,
    excerpt: "The GENIUS Act established the first federal U.S. stablecoin licensing framework — PPSI status, HQLA reserves, monthly attestations — and reshaped global stablecoin policy.",
    author: "Stablecoin Intelligence Research",
    publishedAt: new Date("2026-05-12"),
    status: "published",
    viewCount: 0,
    readTime: "8 min read",
    faqData: [
      {
        question: "What is the GENIUS Act?",
        answer: "The Guiding and Establishing National Innovation for U.S. Stablecoins (GENIUS) Act, signed in 2025, is the first U.S. federal stablecoin law. It establishes a dual federal-state licensing path called Permitted Payment Stablecoin Issuer (PPSI).",
      },
      {
        question: "Are payment stablecoins securities?",
        answer: "No. The GENIUS Act codifies that payment stablecoins are not securities under federal U.S. law, ending years of regulatory ambiguity.",
      },
      {
        question: "Can stablecoin issuers pay yield to retail holders?",
        answer: "Not as a PPSI under the GENIUS Act. The act prohibits PPSI issuers from paying yield directly to retail holders. Yield-bearing dollar products operate as tokenised money market funds under SEC jurisdiction instead.",
      },
      {
        question: "Does the GENIUS Act cover algorithmic stablecoins?",
        answer: "No. The act explicitly does not cover algorithmic stablecoins, which remain outside the PPSI framework and are de facto unregulated at the federal level pending future Congressional action.",
      },
    ],
    relatedArticles: [
      "bsp-stablecoin-regulation",
      "ojk-indonesia-stablecoin-framework",
      "bnm-malaysia-vasp-compliance",
      "sbv-vietnam-digital-assets",
    ],
    createdAt: new Date("2026-05-12"),
    updatedAt: new Date("2026-05-12"),
  },
];

/**
 * SEA region landing-page configuration.
 *
 * Each entry powers `/stablecoins/region/:slug`, the related knowledge article
 * cross-link, and a sitemap URL. Kept in `shared/` so the client page and
 * the server sitemap generator both read the same source.
 */

export type RegionSlug = 'philippines' | 'indonesia' | 'malaysia' | 'vietnam';

export type RegionConfig = {
  slug: RegionSlug;
  name: string;
  countryCode: 'PH' | 'ID' | 'MY' | 'VN';
  hreflang: 'en-PH' | 'en-ID' | 'en-MY' | 'en-VN';
  localCurrency: 'PHP' | 'IDR' | 'MYR' | 'VND';
  continent: 'Asia';
  regulator: {
    abbr: 'BSP' | 'OJK' | 'BNM' | 'SBV';
    fullName: string;
    website: string;
    licensingFramework: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  intro: string;
  faqs: { question: string; answer: string }[];
  relatedKnowledgeSlug: string;
};

export const REGIONS: RegionConfig[] = [
  {
    slug: 'philippines',
    name: 'Philippines',
    countryCode: 'PH',
    hreflang: 'en-PH',
    localCurrency: 'PHP',
    continent: 'Asia',
    regulator: {
      abbr: 'BSP',
      fullName: 'Bangko Sentral ng Pilipinas',
      website: 'https://www.bsp.gov.ph',
      licensingFramework: 'Virtual Asset Service Provider (VASP) framework under BSP Circular 1108',
    },
    hero: {
      eyebrow: 'Stablecoin Intelligence RESEARCH',
      title: 'Philippines Stablecoins',
      subtitle: 'Live prices, BSP-licensed issuers, OFW remittance corridors, and on-chain PHP-pegged stablecoins.',
    },
    intro: 'The Philippines is one of the top three remittance markets in the world, receiving over $40B per year — and stablecoins have quietly become the rails. PHPC, PHPX, and USD-pegged tokens dominate cross-border flows between the United States, the UAE, Singapore, and Manila. The Bangko Sentral ng Pilipinas (BSP) regulates stablecoin issuance under its Virtual Asset Service Provider (VASP) framework, with PHPC the first peso stablecoin to win a BSP pilot license. This page tracks every stablecoin relevant to Philippine users — peso-pegged tokens, USD stablecoins used in OFW corridors, and the BSP-licensed issuers behind them.',
    faqs: [
      {
        question: 'Are stablecoins legal in the Philippines?',
        answer: 'Yes. The Bangko Sentral ng Pilipinas (BSP) regulates stablecoins under its Virtual Asset Service Provider (VASP) framework (BSP Circular 1108). Licensed VASPs can issue, custody, and exchange stablecoins. PHPC was the first peso stablecoin approved for a BSP pilot.',
      },
      {
        question: 'Which stablecoins are BSP-regulated?',
        answer: 'PHPC (Coins.ph) is the only PHP-pegged stablecoin issued under direct BSP pilot supervision today. USD stablecoins like USDT and USDC are not BSP-issued, but BSP-licensed VASPs (Coins.ph, PDAX, Maya) are authorised to offer them to Filipino users.',
      },
      {
        question: 'Can OFWs use stablecoins to send money home?',
        answer: 'Yes. The US-to-Philippines remittance corridor sees billions in stablecoin volume per quarter, largely USDT and USDC settled via on-chain rails and converted to PHP via licensed VASPs. Fees are typically a fraction of traditional wire or Western Union pricing.',
      },
      {
        question: 'Is there a peso stablecoin?',
        answer: 'Yes — PHPC, issued by Coins.ph, is the primary peso-pegged stablecoin and is reserved 1:1 with PHP held in regulated Philippine banks. PHPX is a separate peso-pegged token also operating in the market.',
      },
      {
        question: 'What is the BSP VASP licensing process?',
        answer: 'Applicants must demonstrate adequate capitalisation (minimum PHP 50M), AML/CFT controls, fit-and-proper directors, IT and cybersecurity readiness, and a sound business plan. BSP Circular 1108 sets the full framework; the BSP also runs a regulatory sandbox for novel use cases.',
      },
      {
        question: 'How do I check if a Philippine exchange is licensed?',
        answer: 'The BSP publishes a list of licensed VASPs at bsp.gov.ph. As of 2026, licensed VASPs include Coins.ph, PDAX, Maya Philippines, Betur, and Topjuan, among others.',
      },
    ],
    relatedKnowledgeSlug: 'bsp-stablecoin-regulation',
  },
  {
    slug: 'indonesia',
    name: 'Indonesia',
    countryCode: 'ID',
    hreflang: 'en-ID',
    localCurrency: 'IDR',
    continent: 'Asia',
    regulator: {
      abbr: 'OJK',
      fullName: 'Otoritas Jasa Keuangan',
      website: 'https://www.ojk.go.id',
      licensingFramework: 'OJK Regulation 27/2024 on Digital Financial Asset Operators (transferred from Bappebti in January 2025)',
    },
    hero: {
      eyebrow: 'Stablecoin Intelligence RESEARCH',
      title: 'Indonesia Stablecoins',
      subtitle: 'OJK-supervised digital asset operators, IDR-pegged tokens, and live prices for the world\'s 4th-largest crypto market.',
    },
    intro: 'Indonesia is one of the largest crypto markets in Asia, with over 20 million registered users and digital asset oversight transferred from Bappebti to the Otoritas Jasa Keuangan (OJK) in January 2025. Stablecoins like USDT, USDC, IDRT, and XIDR power the bulk of on-exchange volume on Indodax, Tokocrypto, Pintu, and Reku. IDR-pegged stablecoins remain a small but growing segment as the OJK finalises its full Digital Financial Asset Operator framework. This page tracks every stablecoin relevant to Indonesian users.',
    faqs: [
      {
        question: 'Who regulates stablecoins in Indonesia?',
        answer: 'The Otoritas Jasa Keuangan (OJK) regulates digital financial assets including stablecoins under OJK Regulation 27/2024, after authority was transferred from Bappebti (the commodities regulator) in January 2025.',
      },
      {
        question: 'Are stablecoins legal in Indonesia?',
        answer: 'Yes, stablecoins are legal as a tradeable digital financial asset on OJK-licensed exchanges. They cannot be used as a payment instrument — only Bank Indonesia\'s rupiah is legal tender — but they may be bought, sold, custodied, and transferred.',
      },
      {
        question: 'Which Indonesian exchanges are OJK-licensed?',
        answer: 'Indodax, Tokocrypto, Pintu, Reku, Triv, Upbit Indonesia, and several others hold OJK Digital Financial Asset Operator licences. The full list is published at ojk.go.id.',
      },
      {
        question: 'Is there a rupiah stablecoin?',
        answer: 'IDRT (Rupiah Token) and XIDR are the two main IDR-pegged stablecoins. Both have reserves held in Indonesian banks and are tradeable on OJK-licensed exchanges.',
      },
      {
        question: 'Do I have to pay tax on stablecoin trades in Indonesia?',
        answer: 'Yes. As of 2026, Indonesia applies a 0.1% income tax and 0.11% VAT on every digital asset transaction, collected by the OJK-licensed exchange at the point of trade.',
      },
      {
        question: 'Can I use stablecoins to send money out of Indonesia?',
        answer: 'Cross-border stablecoin transfers are not prohibited but remain a regulatory grey area. OJK-licensed exchanges restrict withdrawals to verified personal wallets, and large outflows may trigger AML reporting under PPATK rules.',
      },
    ],
    relatedKnowledgeSlug: 'ojk-indonesia-stablecoin-framework',
  },
  {
    slug: 'malaysia',
    name: 'Malaysia',
    countryCode: 'MY',
    hreflang: 'en-MY',
    localCurrency: 'MYR',
    continent: 'Asia',
    regulator: {
      abbr: 'BNM',
      fullName: 'Bank Negara Malaysia',
      website: 'https://www.bnm.gov.my',
      licensingFramework: 'Securities Commission Recognised Market Operator (RMO) framework, with BNM oversight on payment-token use cases',
    },
    hero: {
      eyebrow: 'Stablecoin Intelligence RESEARCH',
      title: 'Malaysia Stablecoins',
      subtitle: 'SC-recognised exchanges, BNM payment-token guidance, MYR-pegged tokens, and live prices for Malaysian users.',
    },
    intro: 'Malaysia\'s stablecoin landscape is shaped by two regulators — the Securities Commission (SC) licenses crypto exchanges as Recognised Market Operators (RMOs), while Bank Negara Malaysia (BNM) oversees any use of digital tokens for payments. MYR-pegged stablecoins remain limited (MYRC is the principal example) but USD stablecoin volume on Luno Malaysia, Tokenize Xchange, and SINEGY drives significant retail and corporate activity. This page tracks every stablecoin relevant to Malaysian users — local-currency tokens, the USD stablecoins traded on SC-licensed venues, and the issuers behind them.',
    faqs: [
      {
        question: 'Who regulates stablecoins in Malaysia?',
        answer: 'The Securities Commission Malaysia (SC) licenses crypto exchanges as Recognised Market Operators (RMOs) and classifies most stablecoins as digital assets. Bank Negara Malaysia (BNM) regulates any payment-token use case under the Financial Services Act.',
      },
      {
        question: 'Are stablecoins legal in Malaysia?',
        answer: 'Yes. Stablecoins are legal to buy, sell, and custody on SC-licensed exchanges. BNM has stated that digital assets including stablecoins are not legal tender, and merchants are not obliged to accept them.',
      },
      {
        question: 'Which Malaysian exchanges are SC-licensed?',
        answer: 'Luno Malaysia, Tokenize Xchange, SINEGY, MX Global, and Hata are Recognised Market Operators registered with the Securities Commission. Only these venues may legally offer stablecoin trading to Malaysian retail users.',
      },
      {
        question: 'Is there a ringgit stablecoin?',
        answer: 'MYRC is the principal MYR-pegged stablecoin in the Malaysian market today. Several local fintechs have explored ringgit stablecoin issuance but BNM and SC approval for retail launch has been limited.',
      },
      {
        question: 'Can businesses accept stablecoin payments in Malaysia?',
        answer: 'Businesses may accept stablecoins by mutual agreement, but they must comply with BNM\'s electronic money rules if the stablecoin functions as a payment instrument, and with SC rules if it is treated as a digital asset.',
      },
      {
        question: 'How is stablecoin gain taxed in Malaysia?',
        answer: 'Malaysia does not levy capital gains tax on individual crypto profits, but active or commercial trading may be classified as business income and taxed at ordinary rates. Always consult LHDN guidance for your specific situation.',
      },
    ],
    relatedKnowledgeSlug: 'bnm-malaysia-vasp-compliance',
  },
  {
    slug: 'vietnam',
    name: 'Vietnam',
    countryCode: 'VN',
    hreflang: 'en-VN',
    localCurrency: 'VND',
    continent: 'Asia',
    regulator: {
      abbr: 'SBV',
      fullName: 'State Bank of Vietnam',
      website: 'https://www.sbv.gov.vn',
      licensingFramework: 'Digital Asset Resolution 100/NQ-CP (2025) — pilot framework with SBV, MOF, and MIC; full law expected 2026-2027',
    },
    hero: {
      eyebrow: 'Stablecoin Intelligence RESEARCH',
      title: 'Vietnam Stablecoins',
      subtitle: 'Live prices, SBV pilot framework, VND-related tokens, and the stablecoins powering one of Asia\'s most active retail crypto markets.',
    },
    intro: 'Vietnam consistently ranks in the global top three for grass-roots crypto adoption — and stablecoins are at the centre. USDT in particular powers the bulk of peer-to-peer volume between Vietnamese users, freelancers paid by overseas clients, and small merchants. The State Bank of Vietnam (SBV) is finalising a digital asset pilot framework under Resolution 100/NQ-CP (2025), with the full Digital Asset Law expected in 2026-2027. Until the framework is law, stablecoins occupy a tolerated-but-unregulated zone — legal to hold and trade peer-to-peer, but not legal tender. This page tracks every stablecoin relevant to Vietnamese users.',
    faqs: [
      {
        question: 'Are stablecoins legal in Vietnam?',
        answer: 'Stablecoins are not legal tender in Vietnam and the State Bank of Vietnam (SBV) prohibits their use as a payment instrument. They are not, however, banned from being held or traded peer-to-peer. The SBV is finalising a formal digital asset framework under Resolution 100/NQ-CP for full enactment in 2026-2027.',
      },
      {
        question: 'Who regulates digital assets in Vietnam?',
        answer: 'The State Bank of Vietnam (SBV), the Ministry of Finance (MOF), and the Ministry of Information and Communications (MIC) jointly oversee the pilot digital asset framework. The SBV leads on payment-token policy, the MOF on tax and securities aspects, and the MIC on technology compliance.',
      },
      {
        question: 'Is there a Vietnamese dong stablecoin?',
        answer: 'No fully VND-pegged stablecoin has launched publicly as of 2026. Several projects are in pilot under the SBV framework but none has reached general retail availability. USDT remains the dominant on-ramp/off-ramp.',
      },
      {
        question: 'Can I trade USDT in Vietnam?',
        answer: 'Peer-to-peer trading of USDT and other stablecoins is widespread in Vietnam through platforms like Binance P2P, Remitano, and local OTC desks. The SBV has not banned trading, only restricted stablecoin use as a payment instrument for goods and services.',
      },
      {
        question: 'Will Vietnam pass a stablecoin law?',
        answer: 'Yes — the Digital Asset Law is expected to pass in 2026-2027 under the framework of Resolution 100/NQ-CP. The pilot framework already in place defines licensed digital-asset service providers, custody rules, and tax treatment.',
      },
      {
        question: 'How is stablecoin income taxed in Vietnam?',
        answer: 'Vietnam does not have a specific stablecoin tax law yet. Under current general tax rules, profits from digital asset trading may be treated as taxable business income or as other income (5-20%) depending on the activity. The 2026-2027 Digital Asset Law is expected to formalise the tax treatment.',
      },
    ],
    relatedKnowledgeSlug: 'sbv-vietnam-digital-assets',
  },
];

export const REGION_SLUGS: RegionSlug[] = REGIONS.map((r) => r.slug);

export function getRegionByCurrency(currency: string | null | undefined): RegionConfig | undefined {
  if (!currency) return undefined;
  return REGIONS.find((r) => r.localCurrency === currency);
}

export function getRegionBySlug(slug: string): RegionConfig | undefined {
  return REGIONS.find((r) => r.slug === slug);
}

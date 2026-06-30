/**
 * SEO + AEO Utilities for Stablecoin Intelligence
 * Provides functions to dynamically update meta tags and structured data for all pages.
 * Optimized for Google News, AI Overviews, and Answer Engine Optimization (AEO).
 */

export interface SEOConfig {
  title: string;
  description: string;
  keywords?: string;
  author?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
}

const DEFAULT_OG_IMAGE = 'https://example.com/og/stablecoinintel-preview.png';

/**
 * Update page meta tags dynamically
 */
export function updateSEO(config: SEOConfig) {
  const {
    title,
    description,
    keywords,
    author = 'Stablecoin Intelligence Research',
    image = DEFAULT_OG_IMAGE,
    url = window.location.href,
    type = 'website',
    publishedTime,
    modifiedTime,
    section,
  } = config;

  document.title = title;
  updateMetaTag('name', 'title', title);
  updateMetaTag('property', 'og:title', title);
  updateMetaTag('property', 'twitter:title', title);

  updateMetaTag('name', 'description', description);
  updateMetaTag('property', 'og:description', description);
  updateMetaTag('property', 'twitter:description', description);

  if (keywords) updateMetaTag('name', 'keywords', keywords);

  updateMetaTag('name', 'author', author);

  updateMetaTag('property', 'og:image', image);
  updateMetaTag('property', 'twitter:image', image);
  updateMetaTag('property', 'og:image:width', '1200');
  updateMetaTag('property', 'og:image:height', '630');

  updateMetaTag('property', 'og:url', url);
  updateMetaTag('property', 'twitter:url', url);
  updateLinkTag('canonical', url);

  updateMetaTag('property', 'og:type', type);
  updateMetaTag('property', 'og:site_name', 'Stablecoin Intelligence');
  updateMetaTag('name', 'twitter:card', 'summary_large_image');
  updateMetaTag('name', 'twitter:site', '@yourhandle');
  updateMetaTag('name', 'twitter:creator', '@yourhandle');

  if (type === 'article') {
    if (publishedTime) updateMetaTag('property', 'article:published_time', publishedTime);
    if (modifiedTime) updateMetaTag('property', 'article:modified_time', modifiedTime);
    if (section) updateMetaTag('property', 'article:section', section);
    updateMetaTag('property', 'article:author', 'https://example.com/about');
    updateMetaTag('property', 'article:publisher', 'https://example.com');
  }
}

function updateMetaTag(attribute: string, key: string, content: string) {
  let element = document.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function updateLinkTag(rel: string, href: string) {
  let element = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement;
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }
  element.href = href;
}

/**
 * Add JSON-LD structured data to page.
 * Supports multiple schemas via array — each gets its own <script> tag.
 */
export function addStructuredData(data: object | object[]) {
  // Remove all existing structured data scripts added by this function
  document.querySelectorAll('script[type="application/ld+json"][data-stablecoinintel]').forEach(el => el.remove());

  const schemas = Array.isArray(data) ? data : [data];
  schemas.forEach(schema => {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-stablecoinintel', 'true');
    script.text = JSON.stringify(schema);
    document.head.appendChild(script);
  });
}

/**
 * Generate Organization structured data
 */
export function getOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': 'https://example.com/#organization',
    name: 'Stablecoin Intelligence',
    alternateName: 'example.com',
    url: 'https://example.com',
    logo: {
      '@type': 'ImageObject',
      url: 'https://example.com/logo.png',
      width: 200,
      height: 60,
    },
    description: 'Stablecoin intelligence platform tracking 450+ stablecoins in real-time. Breaking news, deep research, and market analysis on stablecoins, digital assets, neobanks, and the future of payments.',
    sameAs: [
      'https://x.com/yourhandle',
      'https://twitter.com/yourhandle',
    ],
    founder: {
      '@type': 'Person',
      name: 'Your Name',
      jobTitle: 'Director, Core Contributor',
      url: 'https://example.com/about',
    },
  };
}

/**
 * Generate WebSite structured data with SearchAction for sitelinks search box
 */
export function getWebSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': 'https://example.com/#website',
    name: 'Stablecoin Intelligence',
    url: 'https://example.com',
    description: 'Track 450+ stablecoins in real-time. Breaking news, deep research, and market intelligence on stablecoins, digital assets, neobanks, and the future of payments.',
    publisher: {
      '@id': 'https://example.com/#organization',
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: 'https://example.com/news?q={search_term_string}',
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

/**
 * Generate NewsArticle structured data — AEO-optimized with Person author,
 * keywords, and speakable for AI voice/snippet extraction.
 */
export function getArticleSchema(article: {
  title: string;
  description: string;
  author: string;
  datePublished: string;
  dateModified?: string;
  image?: string;
  url: string;
  category?: string;
  keywords?: string[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    '@id': article.url,
    headline: article.title,
    description: article.description,
    image: {
      '@type': 'ImageObject',
      url: article.image || DEFAULT_OG_IMAGE,
      width: 1456,
      height: 816,
    },
    datePublished: article.datePublished,
    dateModified: article.dateModified || article.datePublished,
    author: {
      '@type': 'Person',
      name: 'Your Name',
      url: 'https://example.com/about',
      jobTitle: 'Director, Core Contributor',
      worksFor: {
        '@id': 'https://example.com/#organization',
      },
    },
    publisher: {
      '@id': 'https://example.com/#organization',
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': article.url,
    },
    articleSection: article.category,
    keywords: article.keywords || ['stablecoin', 'digital assets', 'payments', 'crypto', article.category || ''].filter(Boolean),
    inLanguage: 'en-US',
    isAccessibleForFree: true,
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', 'h2', '.article-description'],
    },
  };
}

/**
 * Generate BreadcrumbList structured data for navigation context
 */
export function getBreadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * Generate FAQ structured data for AEO — AI systems prioritize FAQ content
 * for direct answer extraction.
 */
export function getFAQSchema(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

/**
 * Generate CollectionPage structured data for news/glossary listing pages
 */
export function getCollectionPageSchema(config: {
  name: string;
  description: string;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: config.name,
    description: config.description,
    url: config.url,
    publisher: {
      '@id': 'https://example.com/#organization',
    },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Stablecoin Intelligence', item: 'https://example.com' },
        { '@type': 'ListItem', position: 2, name: config.name, item: config.url },
      ],
    },
  };
}

/**
 * Per-stablecoin Product schema — lets agents + search engines extract live coin
 * data (price, market cap, issuer, peg, chains, status). Product is the best-
 * supported schema.org type for an at-a-glance financial instrument.
 */
export function getStablecoinProductSchema(coin: {
  name: string;
  ticker: string;
  url: string;
  price?: number | null;
  peg?: string | null;
  marketCap?: number | null;
  issuer?: string | null;
  image?: string | null;
  blockchains?: string[];
  status?: string | null;
  description?: string | null;
}) {
  const props: Record<string, unknown>[] = [];
  if (coin.marketCap != null) props.push({ '@type': 'PropertyValue', name: 'Market cap', value: coin.marketCap, unitText: 'USD' });
  if (coin.peg) props.push({ '@type': 'PropertyValue', name: 'Peg', value: coin.peg });
  if (coin.blockchains?.length) props.push({ '@type': 'PropertyValue', name: 'Blockchains', value: coin.blockchains.join(', ') });
  if (coin.status) props.push({ '@type': 'PropertyValue', name: 'Status', value: coin.status });
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': coin.url,
    name: `${coin.name} (${coin.ticker})`,
    alternateName: coin.ticker,
    category: 'Stablecoin',
    description: coin.description || `${coin.name} (${coin.ticker}) — ${coin.peg || 'USD'}-pegged stablecoin. Live price, market cap, peg deviation, chains and issuer on Stablecoin Intelligence.`,
    ...(coin.image ? { image: coin.image } : {}),
    ...(coin.issuer ? { brand: { '@type': 'Organization', name: coin.issuer } } : {}),
    ...(coin.price != null
      ? { offers: { '@type': 'Offer', price: coin.price, priceCurrency: coin.peg || 'USD', availability: 'https://schema.org/InStock', url: coin.url } }
      : {}),
    ...(props.length ? { additionalProperty: props } : {}),
    publisher: { '@id': 'https://example.com/#organization' },
  };
}

/**
 * ItemList for the stablecoin directory — declares the catalogue as a ranked,
 * searchable list so agents know it's a dataset of coins (capped to stay lean).
 */
export function getStablecoinItemListSchema(
  coins: { name: string; ticker: string; slug?: string | null; image?: string | null }[],
  limit = 50,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Stablecoin directory',
    description: 'Live directory of stablecoins ranked by market cap.',
    numberOfItems: coins.length,
    itemListElement: coins.slice(0, limit).map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `https://example.com/stablecoins/${c.slug || c.ticker.toLowerCase()}`,
      name: `${c.name} (${c.ticker})`,
      ...(c.image ? { image: c.image } : {}),
    })),
  };
}

/**
 * Dataset schema for the whole catalogue — signals to agents/search that Stablecoin Intelligence
 * publishes a structured, queryable stablecoin dataset.
 */
export function getStablecoinDatasetSchema(count?: number) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': 'https://example.com/stablecoins#dataset',
    name: 'Stablecoin Intelligence Stablecoin Dataset',
    description: `Live dataset of ${count || '500+'} stablecoins — price, market cap, 24h volume, peg deviation, backing type, blockchains, issuer and regulatory status. Updated continuously.`,
    url: 'https://example.com/stablecoins',
    keywords: ['stablecoin', 'stablecoins', 'market cap', 'price', 'peg', 'USDT', 'USDC', 'DAI', 'depeg', 'crypto', 'digital assets'],
    creator: { '@id': 'https://example.com/#organization' },
    isAccessibleForFree: true,
  };
}

/**
 * Sitemap generation for Stablecoin Intelligence
 * Generates XML sitemap dynamically based on database content
 * Covers: static pages, news articles (with Google News tags), glossary terms, knowledge articles
 *
 * Google News sitemap spec: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 */
import { getDb } from './db';
import { articles as articlesTable, glossaryTerms, knowledgeArticles, publicStablecoins } from '../drizzle/schema';
import { desc, sql, eq } from 'drizzle-orm';
import { REGIONS } from '@shared/regions';
import { staticKnowledgeArticles } from './static-data/knowledge';
import { canonicalKey } from './routers/stablecoins';
import { toIsoSafeOrNull } from './services/safe-date';

export interface SitemapURL {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
  newsTitle?: string;
  newsPublicationDate?: string;
  newsPublicationName?: string;
  newsLanguage?: string;
}

export async function generateSitemap(): Promise<string> {
  const baseUrl = 'https://example.com';
  const urls: SitemapURL[] = [];

  // Static pages (admin/* and the /knowledge-center alias are excluded)
  urls.push(
    { loc: `${baseUrl}/`, changefreq: 'daily', priority: 1.0 },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: 0.5 },
    { loc: `${baseUrl}/news`, changefreq: 'hourly', priority: 0.9 },
    { loc: `${baseUrl}/stablecoins`, changefreq: 'daily', priority: 0.9 },
    { loc: `${baseUrl}/chains`, changefreq: 'daily', priority: 0.8 },
    { loc: `${baseUrl}/currencies`, changefreq: 'daily', priority: 0.8 },
    { loc: `${baseUrl}/yield`, changefreq: 'daily', priority: 0.8 },
    { loc: `${baseUrl}/backing`, changefreq: 'daily', priority: 0.8 },
    { loc: `${baseUrl}/ramps`, changefreq: 'weekly', priority: 0.7 },
    { loc: `${baseUrl}/safety`, changefreq: 'daily', priority: 0.9 },
    { loc: `${baseUrl}/safety/methodology`, changefreq: 'monthly', priority: 0.6 },
    { loc: `${baseUrl}/knowledge`, changefreq: 'weekly', priority: 0.8 },
    { loc: `${baseUrl}/knowledge/glossary`, changefreq: 'weekly', priority: 0.8 },
    { loc: `${baseUrl}/knowledge/databank`, changefreq: 'weekly', priority: 0.7 },
    { loc: `${baseUrl}/knowledge/research`, changefreq: 'weekly', priority: 0.7 },
    // /swap and /send are intentionally excluded — placeholder pages not ready for indexing
  );

  // Region landing pages (Phase I)
  for (const region of REGIONS) {
    urls.push({
      loc: `${baseUrl}/stablecoins/region/${region.slug}`,
      changefreq: 'weekly',
      priority: 0.85,
    });
  }

  // Static knowledge articles (databank/research). When a DB row exists with the
  // same slug it is emitted by the DB loop below; static-only slugs are added here.
  const staticPublishedSlugs = new Set<string>();
  for (const article of staticKnowledgeArticles) {
    if (article.status !== 'published' || !article.slug) continue;
    staticPublishedSlugs.add(article.slug);
    const section = article.contentType === 'research' ? 'research' : 'databank';
    urls.push({
      loc: `${baseUrl}/knowledge/${section}/${article.slug}`,
      // toIsoSafeOrNull handles both Date objects and string columns; a raw
      // .toISOString() throws TypeError on a string / RangeError on a bad Date.
      lastmod: toIsoSafeOrNull(article.updatedAt ?? article.publishedAt) ?? new Date().toISOString(),
      changefreq: 'monthly',
      priority: 0.75,
    });
  }

  try {
    const db = await getDb();
    if (!db) {
      console.warn('[Sitemap] Database not available, returning static pages only');
      return generateXML(urls);
    }

    // News articles with Google News tags
    const articlesList = await db
      .select()
      .from(articlesTable)
      .orderBy(desc(articlesTable.publishedAt));

    for (const article of articlesList) {
      if (!article.slug) continue;
      if (article.status && article.status !== 'published') continue;

      // toIsoSafeOrNull so a single garbage date string in the DB can't throw
      // RangeError and 500 the WHOLE sitemap — it just falls through to the next
      // candidate (and ultimately "now").
      const pubDate =
        toIsoSafeOrNull(article.publishedAt) ??
        toIsoSafeOrNull(article.createdAt) ??
        new Date().toISOString();

      const lastmod = toIsoSafeOrNull(article.updatedAt) ?? pubDate;

      urls.push({
        loc: `${baseUrl}/news/${article.slug}`,
        lastmod,
        changefreq: 'weekly',
        priority: 0.8,
        newsTitle: article.title,
        newsPublicationDate: pubDate,
        newsPublicationName: 'Stablecoin Intelligence',
        newsLanguage: 'en',
      });
    }

    // Glossary terms
    const termsList = await db
      .select()
      .from(glossaryTerms)
      .orderBy(glossaryTerms.term);

    for (const term of termsList) {
      if (!term.slug) continue;
      urls.push({
        loc: `${baseUrl}/knowledge/glossary/${term.slug}`,
        lastmod: toIsoSafeOrNull(term.updatedAt),
        changefreq: 'monthly',
        priority: 0.6,
      });
    }

    // Knowledge articles (databank + research)
    const knowledgeList = await db
      .select()
      .from(knowledgeArticles)
      .orderBy(desc(knowledgeArticles.publishedAt));

    for (const article of knowledgeList) {
      if (!article.slug) continue;
      if (article.status && article.status !== 'published') continue;
      if (staticPublishedSlugs.has(article.slug)) continue; // already emitted above
      const section = article.contentType === 'research' ? 'research' : 'databank';
      urls.push({
        loc: `${baseUrl}/knowledge/${section}/${article.slug}`,
        lastmod: toIsoSafeOrNull(article.updatedAt),
        changefreq: 'monthly',
        priority: 0.7,
      });
    }

    // Compare pair URLs — every 2-combination of the top 20 stablecoins by mcap.
    // /vs/:tickers route accepts hyphen-joined ticker lists; we emit the canonical
    // alphabetical form so duplicates do not get crawled.
    try {
      const topRows = await db
        .select({ ticker: publicStablecoins.ticker })
        .from(publicStablecoins)
        .orderBy(sql`cast(${publicStablecoins.marketCap} as numeric) desc nulls last`)
        .limit(20);
      const tickers = topRows
        .map((r) => (r.ticker || '').toLowerCase())
        .filter(Boolean);
      for (let i = 0; i < tickers.length; i++) {
        for (let j = i + 1; j < tickers.length; j++) {
          const [a, b] = [tickers[i], tickers[j]].sort();
          urls.push({
            loc: `${baseUrl}/vs/${a}-${b}`,
            changefreq: 'monthly',
            priority: 0.7,
          });
        }
      }
    } catch (cmpErr) {
      console.warn('[Sitemap] Compare-pair generation failed:', cmpErr);
    }

    // Individual coin detail pages — one URL per CANONICAL coin. Dedupe chain/
    // bridge variants by canonicalKey (NEVER one URL per raw row, or the same
    // coin appears 3-4×). Slug matches the client link form: coingeckoId when
    // present, else lowercased ticker.
    try {
      const coinRows = await db
        .select({ ticker: publicStablecoins.ticker, coingeckoId: publicStablecoins.coingeckoId })
        .from(publicStablecoins)
        .where(eq(publicStablecoins.live, 1));
      const seenCoins = new Map<string, string>();
      for (const r of coinRows) {
        if (!r.ticker) continue;
        const key = canonicalKey(r.ticker, r.coingeckoId);
        if (seenCoins.has(key)) continue;
        seenCoins.set(key, (r.coingeckoId || r.ticker).toLowerCase());
      }
      for (const slug of seenCoins.values()) {
        urls.push({
          loc: `${baseUrl}/stablecoins/${slug}`,
          changefreq: 'daily',
          priority: 0.7,
        });
      }
    } catch (coinErr) {
      console.warn('[Sitemap] Coin-page generation failed:', coinErr);
    }

  } catch (error) {
    console.error('[Sitemap] Error fetching dynamic content:', error);
  }

  return generateXML(urls);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateXML(urls: SitemapURL[]): string {
  const urlEntries = urls.map(url => {
    const newsTag = url.newsTitle && url.newsPublicationDate
      ? `
    <news:news>
      <news:publication>
        <news:name>${escapeXml(url.newsPublicationName || 'Stablecoin Intelligence')}</news:name>
        <news:language>${url.newsLanguage || 'en'}</news:language>
      </news:publication>
      <news:publication_date>${url.newsPublicationDate}</news:publication_date>
      <news:title>${escapeXml(url.newsTitle)}</news:title>
    </news:news>`
      : '';

    return `  <url>
    <loc>${escapeXml(url.loc)}</loc>${url.lastmod ? `
    <lastmod>${url.lastmod}</lastmod>` : ''}${url.changefreq ? `
    <changefreq>${url.changefreq}</changefreq>` : ''}${url.priority !== undefined ? `
    <priority>${url.priority}</priority>` : ''}${newsTag}
  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urlEntries.join('\n')}
</urlset>`;
}

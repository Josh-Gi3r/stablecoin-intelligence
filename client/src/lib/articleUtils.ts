/**
 * Strips all markdown metadata and formatting from article content,
 * leaving only clean readable prose for display in cards and excerpts.
 *
 * Handles: headings, bold/italic, Category lines, date lines, blockquotes,
 * markdown tables, footnote refs, horizontal rules, list markers, links.
 *
 * This runs on every article regardless of format, so new articles
 * always display cleanly without manual intervention.
 */
export function cleanArticleContent(content: string): string {
  return content
    // Strip HTML tags first (for HTML-formatted articles like press releases)
    .replace(/<[^>]+>/g, ' ')
    // Decode common HTML entities
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    // Remove markdown headings (# ## ### etc)
    .replace(/^#{1,6}\s+.+$/gm, '')
    // Remove **Category**: ... lines (any bold label followed by colon)
    .replace(/^\*\*[^*]+\*\*\s*:[^\n]*/gm, '')
    // Remove Category: ... lines without bold markers
    .replace(/^Category\s*:[^\n]*/gim, '')
    // Remove bold date lines like **February 18, 2026** - or **Feb 18, 2026**
    .replace(/^\*\*[A-Za-z]+ \d{1,2},?\s*\d{4}\*\*\s*[-–]?\s*/gm, '')
    // Remove standalone date lines like "February 18, 2026" at start of line
    .replace(/^[A-Za-z]+ \d{1,2},?\s*\d{4}\s*$/gm, '')
    // Remove blockquote markers (> ...)
    .replace(/^>\s*/gm, '')
    // Remove markdown table rows (| col | col |)
    .replace(/^\|.*\|\s*$/gm, '')
    // Remove table separator rows (|---|---|)
    .replace(/^[|\s-]+$/gm, '')
    // Remove horizontal rules (--- or *** or ___)
    .replace(/^[-*_]{3,}\s*$/gm, '')
    // Remove footnote references like [1] or [^1]
    .replace(/\[\^?\d+\]/g, '')
    // Remove markdown links, keep text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove bold markers
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    // Remove italic markers
    .replace(/\*([^*]+)\*/g, '$1')
    // Remove list markers
    .replace(/^[-*+]\s+/gm, '')
    // Remove numbered list markers
    .replace(/^\d+\.\s+/gm, '')
    // Remove inline code
    .replace(/`([^`]+)`/g, '$1')
    // Collapse multiple blank lines into single space
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    // Remove multiple spaces
    .replace(/\s{2,}/g, ' ')
    // Strip leading punctuation/dashes/commas left by metadata removal
    .replace(/^[,\-–—.;:\s]+/, '')
    .trim();
}

/**
 * Returns a clean excerpt from article content, truncated to maxLength chars.
 * Strips all markdown metadata before truncating.
 */
export function getCleanExcerpt(content: string, maxLength: number = 200): string {
  const cleaned = cleanArticleContent(content);
  if (cleaned.length <= maxLength) return cleaned;
  // Truncate at word boundary
  const truncated = cleaned.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');
  return (lastSpace > 0 ? truncated.substring(0, lastSpace) : truncated) + '...';
}

/**
 * Clean article content by removing YAML frontmatter, duplicate titles,
 * meta descriptions, FAQ sections, Related Articles sections, and Schema Markup.
 * 
 * This ensures clean rendering in the article body without duplicate content
 * that's already displayed in dedicated UI sections.
 */

export function cleanArticleContent(content: string, title: string): string {
  let cleaned = content;

  // 1. Remove YAML frontmatter (both standard --- format and raw format)
  cleaned = cleaned.replace(/^---\n[\s\S]*?\n---\n\n/m, '');
  cleaned = cleaned.replace(/^title:.*?\n/gm, '');
  cleaned = cleaned.replace(/^description:.*?\n/gm, '');
  cleaned = cleaned.replace(/^url:.*?\n/gm, '');
  cleaned = cleaned.replace(/^datePublished:.*?\n/gm, '');
  cleaned = cleaned.replace(/^dateModified:.*?\n/gm, '');

  // 2. Remove "**Meta Description**:" lines
  cleaned = cleaned.replace(/\*\*Meta Description\*\*:.*?\n\n/gs, '');

  // 3. Remove duplicate H1 titles (exact match or containing main title keywords)
  const titleWords = title.split(' ').filter(w => w.length > 3);
  cleaned = cleaned.replace(new RegExp(`^# ${title}\\n\\n`, 'm'), '');
  cleaned = cleaned.replace(new RegExp(`^## ${title}\\n\\n`, 'm'), '');
  
  // Remove H2 that contains most title keywords
  if (titleWords.length >= 2) {
    const titlePattern = titleWords.slice(0, 3).join('.*?');
    cleaned = cleaned.replace(new RegExp(`^## .*?${titlePattern}.*?\\n\\n`, 'mi'), '');
  }

  // 4. Remove "TL;DR:" labels while preserving content
  // Handle H2 format: ## TL;DR
  cleaned = cleaned.replace(/^## TL;DR\n\n/m, '');
  
  // Handle blockquote format: > **TL;DR**: content
  // Convert to plain blockquote without label
  cleaned = cleaned.replace(/^> \*\*TL;DR\*\*:\s*/gm, '> ');

  // 5. Remove FAQ section (will be rendered separately with accordion)
  // The FAQ section starts with "## Frequently Asked Questions" and contains
  // multiple Q&A pairs in the format: **Q: text** followed by A: text
  // Remove from "## Frequently Asked Questions" until we see \n\n## (double newline + next heading) or end
  // Use greedy match to ensure we capture all Q&A pairs
  cleaned = cleaned.replace(/## Frequently Asked Questions\n\n[\s\S]*?(?=\n\n## |$)/g, '');

  // 6. Remove Related Articles section (will be rendered separately)
  cleaned = cleaned.replace(/^## Related Articles\n\n[\s\S]*?(?=\n## |$)/m, '');

  // 7. Remove Schema Markup section and JSON block
  cleaned = cleaned.replace(/^## Schema Markup\n\n```json[\s\S]*?```\n\n/m, '');
  cleaned = cleaned.replace(/^## Schema Markup\n\n[\s\S]*?(?=\n## |$)/m, '');

  // 8. Trim excessive whitespace and horizontal rules
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  cleaned = cleaned.replace(/^---\n\n/gm, '');
  cleaned = cleaned.trim();

  return cleaned;
}

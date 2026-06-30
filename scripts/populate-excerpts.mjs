/**
 * Populate article excerpts from content
 * Extracts the first meaningful paragraph from each article's content
 */
import postgres from 'postgres';

const sql = postgres(process.env.POSTGRES_URL, { ssl: { rejectUnauthorized: false } });

function extractExcerpt(content, maxLength = 2000) {
  if (!content) return '';
  
  // Remove markdown headers (# ## ###)
  let text = content.replace(/^#{1,6}\s+.+$/gm, '');
  
  // Remove bold/italic markers
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/_([^_]+)_/g, '$1');
  
  // Remove category/date lines like "**Category**: ..."
  text = text.replace(/^\*?\*?Category\*?\*?:.+$/gm, '');
  text = text.replace(/^\*?\*?February.+\d{4}\*?\*?\s*-?\s*/gm, '');
  text = text.replace(/^\*?\*?January.+\d{4}\*?\*?\s*-?\s*/gm, '');
  text = text.replace(/^\*?\*?March.+\d{4}\*?\*?\s*-?\s*/gm, '');
  
  // Remove horizontal rules
  text = text.replace(/^---+$/gm, '');
  
  // Remove collection headers like "# Stablecoin Intelligence Trading & Investment Articles - Complete Collection"
  text = text.replace(/^#\s+Stablecoin Intelligence.+$/gm, '');
  
  // Remove numbered article headers like "## 1. Article Title"
  text = text.replace(/^##\s+\d+\.\s+.+$/gm, '');
  
  // Split into lines and find first substantial paragraph
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  
  // Find first line that looks like a real sentence (not a header, not metadata)
  let excerpt = '';
  for (const line of lines) {
    // Skip lines that are too short, look like headers, or are metadata
    if (line.length < 30) continue;
    if (line.startsWith('#')) continue;
    if (line.startsWith('**') && line.endsWith('**')) continue;
    if (/^\*\*[A-Z][a-z]+\*\*:/.test(line)) continue; // Bold label: value
    
    excerpt = line;
    break;
  }
  
  if (!excerpt) return '';
  
  // Truncate to maxLength at a word boundary
  if (excerpt.length > maxLength) {
    excerpt = excerpt.substring(0, maxLength).replace(/\s+\S*$/, '') + '...';
  }
  
  return excerpt;
}

async function main() {
  console.log('Fetching articles...');
  const articles = await sql`SELECT id, title, content, excerpt FROM articles WHERE status = 'published'`;
  console.log(`Found ${articles.length} published articles`);
  
  let updated = 0;
  let skipped = 0;
  
  for (const article of articles) {
    // Force update all excerpts (re-generate with longer length)
    
    const excerpt = extractExcerpt(article.content);
    if (!excerpt) {
      console.log(`  [SKIP] No excerpt found for: ${article.title}`);
      skipped++;
      continue;
    }
    
    await sql`UPDATE articles SET excerpt = ${excerpt} WHERE id = ${article.id}`;
    console.log(`  [OK] ${article.title.substring(0, 60)}...`);
    console.log(`       -> ${excerpt.substring(0, 80)}...`);
    updated++;
  }
  
  console.log(`\nDone! Updated: ${updated}, Skipped: ${skipped}`);
  await sql.end();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

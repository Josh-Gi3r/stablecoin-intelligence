/**
 * Format long text descriptions into readable paragraphs
 * Splits text at logical boundaries and adds proper spacing
 */

/**
 * Format a long description text into readable paragraphs
 * @param text - Raw description text (possibly from CoinGecko API)
 * @returns Formatted text with paragraph breaks
 */
export function formatDescription(text: string | undefined | null): string {
  if (!text) return '';
  
  // Remove excessive whitespace and normalize
  let formatted = text.trim().replace(/\s+/g, ' ');
  
  // Split into sentences (basic sentence detection)
  const sentences = formatted.match(/[^.!?]+[.!?]+/g) || [formatted];
  
  // Group sentences into paragraphs (roughly 3-4 sentences per paragraph)
  const paragraphs: string[] = [];
  let currentParagraph: string[] = [];
  let sentenceCount = 0;
  
  for (const sentence of sentences) {
    currentParagraph.push(sentence.trim());
    sentenceCount++;
    
    // Create new paragraph after 3-4 sentences, or if sentence is very long
    if (sentenceCount >= 3 || sentence.length > 200) {
      paragraphs.push(currentParagraph.join(' '));
      currentParagraph = [];
      sentenceCount = 0;
    }
  }
  
  // Add remaining sentences as final paragraph
  if (currentParagraph.length > 0) {
    paragraphs.push(currentParagraph.join(' '));
  }
  
  // Join paragraphs with double line breaks
  return paragraphs.join('\n\n');
}

/**
 * Truncate description to a maximum length with ellipsis
 * @param text - Text to truncate
 * @param maxLength - Maximum character length
 * @returns Truncated text
 */
export function truncateDescription(text: string, maxLength: number = 500): string {
  if (text.length <= maxLength) return text;
  
  // Find last complete sentence before maxLength
  const truncated = text.substring(0, maxLength);
  const lastPeriod = truncated.lastIndexOf('.');
  
  if (lastPeriod > 0) {
    return truncated.substring(0, lastPeriod + 1);
  }
  
  return truncated.trim() + '...';
}

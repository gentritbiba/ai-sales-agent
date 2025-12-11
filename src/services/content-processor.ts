/**
 * Content processor for cleaning and truncating web content before LLM processing.
 * Removes noise (scripts, styles, navigation, etc.) and truncates to reasonable size.
 */

const MAX_CHARS_PER_SOURCE = 15000;

// Patterns for noise removal
const NOISE_PATTERNS: RegExp[] = [
  // Script and style tags with content
  /<script\b[^>]*>[\s\S]*?<\/script>/gi,
  /<style\b[^>]*>[\s\S]*?<\/style>/gi,
  /<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,

  // Navigation, header, footer elements
  /<nav\b[^>]*>[\s\S]*?<\/nav>/gi,
  /<header\b[^>]*>[\s\S]*?<\/header>/gi,
  /<footer\b[^>]*>[\s\S]*?<\/footer>/gi,
  /<aside\b[^>]*>[\s\S]*?<\/aside>/gi,

  // Common ad/tracking elements
  /<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi,
  /<object\b[^>]*>[\s\S]*?<\/object>/gi,
  /<embed\b[^>]*>[\s\S]*?<\/embed>/gi,

  // HTML comments
  /<!--[\s\S]*?-->/g,

  // Inline event handlers and data attributes
  /\s(on\w+|data-[\w-]+)="[^"]*"/gi,
  /\s(on\w+|data-[\w-]+)='[^']*'/gi,

  // SVG elements (often icons/graphics)
  /<svg\b[^>]*>[\s\S]*?<\/svg>/gi,

  // Empty tags and excessive whitespace handled separately
];

// Text patterns to remove (after HTML stripping)
const TEXT_NOISE_PATTERNS: RegExp[] = [
  // Cookie/GDPR notices
  /we use cookies[\s\S]{0,500}(accept|agree|consent)/gi,
  /this (website|site) uses cookies[\s\S]{0,500}(accept|agree|consent)/gi,
  /cookie (policy|notice|settings)[\s\S]{0,200}/gi,
  /gdpr[\s\S]{0,300}consent/gi,

  // Privacy policy snippets
  /privacy policy[\s\S]{0,100}click here/gi,

  // Social media share buttons text
  /share (on|to|via) (facebook|twitter|linkedin|pinterest|email)/gi,
  /follow us on/gi,

  // Newsletter signup
  /subscribe to (our|the) newsletter/gi,
  /sign up for (our|the) (newsletter|updates)/gi,

  // Copyright footers
  /©\s*\d{4}[\s\S]{0,100}all rights reserved/gi,
  /copyright\s*©?\s*\d{4}/gi,

  // Common navigation text
  /skip to (main )?content/gi,
  /back to top/gi,
  /read more\.{0,3}$/gim,

  // Loading/placeholder text
  /loading\.{0,3}/gi,
  /please wait/gi,
];

/**
 * Remove HTML noise elements from content
 */
function removeHtmlNoise(content: string): string {
  let cleaned = content;

  for (const pattern of NOISE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  return cleaned;
}

/**
 * Remove noise patterns from plain text
 */
function removeTextNoise(content: string): string {
  let cleaned = content;

  for (const pattern of TEXT_NOISE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  return cleaned;
}

/**
 * Normalize whitespace - collapse multiple spaces/newlines
 */
function normalizeWhitespace(content: string): string {
  return content
    .replace(/[\t ]+/g, ' ')           // Collapse horizontal whitespace
    .replace(/\n\s*\n\s*\n/g, '\n\n')  // Max 2 consecutive newlines
    .replace(/^\s+|\s+$/gm, '')        // Trim lines
    .trim();
}

/**
 * Truncate content to max length, trying to break at sentence/paragraph
 */
function truncateContent(content: string, maxLength: number): string {
  if (content.length <= maxLength) {
    return content;
  }

  // Try to find a good break point near the limit
  const searchStart = Math.max(0, maxLength - 200);
  const searchEnd = maxLength;
  const searchRegion = content.slice(searchStart, searchEnd);

  // Prefer breaking at paragraph, then sentence, then word
  const paragraphBreak = searchRegion.lastIndexOf('\n\n');
  if (paragraphBreak > 0) {
    return content.slice(0, searchStart + paragraphBreak).trim();
  }

  const sentenceBreak = searchRegion.search(/[.!?]\s+[A-Z][^.]*$/);
  if (sentenceBreak > 0) {
    return content.slice(0, searchStart + sentenceBreak + 1).trim();
  }

  const wordBreak = searchRegion.lastIndexOf(' ');
  if (wordBreak > 0) {
    return content.slice(0, searchStart + wordBreak).trim();
  }

  // Hard cut as last resort
  return content.slice(0, maxLength).trim();
}

/**
 * Process raw web content: remove noise and truncate.
 *
 * @param content - Raw content from web extraction (may contain HTML)
 * @param maxChars - Maximum characters to keep (default: 15000)
 * @returns Cleaned and truncated content
 */
export function processContent(
  content: string,
  maxChars: number = MAX_CHARS_PER_SOURCE
): string {
  if (!content || content.trim().length === 0) {
    return '';
  }

  // Step 1: Remove HTML noise elements
  let processed = removeHtmlNoise(content);

  // Step 2: Remove text-based noise patterns
  processed = removeTextNoise(processed);

  // Step 3: Normalize whitespace
  processed = normalizeWhitespace(processed);

  // Step 4: Truncate to max length
  processed = truncateContent(processed, maxChars);

  return processed;
}

/**
 * Process multiple content pieces and join them.
 *
 * @param contents - Array of raw content strings
 * @param maxCharsPerSource - Max chars per individual source
 * @returns Single joined string of processed content
 */
export function processMultipleContents(
  contents: string[],
  maxCharsPerSource: number = MAX_CHARS_PER_SOURCE
): string {
  return contents
    .map(content => processContent(content, maxCharsPerSource))
    .filter(content => content.length > 0)
    .join('\n\n---\n\n');
}

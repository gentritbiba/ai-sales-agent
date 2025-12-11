import { z } from "zod";
import { generateObjectWithRetry, geminiFlashLite } from "../services/ai.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import type { CurationResult, CuratedUrl, UrlCategory } from "../types/index.ts";

// Custom error for URL curation failures
export class UrlCurationError extends Error {
  public override readonly cause?: Error;

  constructor(
    message: string,
    cause?: Error
  ) {
    super(message);
    this.name = "UrlCurationError";
    this.cause = cause;
  }
}

const urlCategorySchema = z.enum([
  "linkedin-person",
  "linkedin-company",
  "website",
  "news",
  "reviews",
  "other",
]);

const curationResultSchema = z.object({
  urls: z.array(
    z.object({
      url: z.string().describe("The URL"),
      category: urlCategorySchema.describe("Category of the URL"),
      priority: z
        .number()
        .min(1)
        .max(10)
        .describe("Priority 1-10, where 10 is most valuable for sales research"),
      description: z.string().describe("Brief description of what this URL contains"),
    })
  ),
  skipped: z.array(
    z.object({
      url: z.string().describe("The skipped URL"),
      reason: z.string().describe("Reason for skipping"),
    })
  ),
});

const CURATOR_SYSTEM_PROMPT = `You are a URL curator for sales research. Your job is to analyze URLs and determine which ones are valuable for learning about a business and its decision-makers.

CATEGORIES:
- linkedin-person: Individual LinkedIn profiles (executives, owners, managers)
- linkedin-company: Company LinkedIn pages
- website: Official company website pages (about, team, services, contact)
- news: News articles, press releases about the company
- reviews: Google reviews, Yelp, industry review sites
- other: Potentially useful but doesn't fit other categories

SKIP these types of URLs:
- Generic directory listings (Yelp search pages, Yellow Pages listings)
- Aggregator sites with minimal info
- Social media that isn't LinkedIn
- Job posting sites
- Clearly irrelevant pages

PRIORITY SCALE (1-10):
10: Official company website, owner LinkedIn profile
8-9: Executive LinkedIn profiles, detailed company pages
6-7: News articles, employee LinkedIn profiles
4-5: Reviews, general business listings
1-3: Tangentially related content`;

export async function curateUrls(
  urls: string[],
  context: { clientName: string; market: string; salesPitch: string; clientId?: string }
): Promise<CurationResult> {
  // Validate input
  if (!Array.isArray(urls)) {
    console.error("[URL Curator] Invalid input: urls must be an array");
    return { urls: [], skipped: [] };
  }

  if (urls.length === 0) {
    return { urls: [], skipped: [] };
  }

  // Validate context
  if (!context.clientName || context.clientName.trim().length === 0) {
    console.warn("[URL Curator] Missing client name, using 'Unknown'");
    context = { ...context, clientName: "Unknown" };
  }

  // Filter and validate URLs
  const validUrls: string[] = [];
  const invalidSkipped: Array<{ url: string; reason: string }> = [];

  for (const url of urls) {
    if (!url || typeof url !== "string" || url.trim().length === 0) {
      invalidSkipped.push({ url: url || "(empty)", reason: "Invalid or empty URL" });
      continue;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        validUrls.push(url);
      } else {
        invalidSkipped.push({ url, reason: `Invalid protocol: ${parsed.protocol}` });
      }
    } catch {
      invalidSkipped.push({ url, reason: "Malformed URL" });
    }
  }

  if (validUrls.length === 0) {
    console.warn(`[URL Curator] No valid URLs to curate for ${context.clientName}`);
    return { urls: [], skipped: invalidSkipped };
  }

  const uniqueUrls = [...new Set(validUrls)];

  try {
    const result = await generateObjectWithRetry({
      model: geminiFlashLite,
      system: CURATOR_SYSTEM_PROMPT,
      prompt: `Analyze and categorize these URLs for sales research on "${context.clientName}" (a ${context.market} business).

Sales context: ${context.salesPitch}

URLs to analyze:
${uniqueUrls.map((url, i) => `${i + 1}. ${url}`).join("\n")}

For each URL:
1. Determine if it's valuable for sales research
2. Categorize it appropriately
3. Assign a priority (1-10)
4. Provide a brief description

Skip URLs that are:
- Generic directory pages
- Aggregator sites with no real content
- Clearly irrelevant to the business
- Duplicate content of other URLs`,
      schema: curationResultSchema,
      schemaName: "CurationResult",
      schemaDescription: "Curated and categorized URLs for sales research",
    });

    // Track token usage
    tokenTracker.track({
      model: "gemini-2.5-flash-lite",
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      operation: "url-curator",
      clientId: context.clientId,
    });

    return {
      urls: result.object.urls.sort((a, b) => b.priority - a.priority),
      skipped: [...invalidSkipped, ...result.object.skipped],
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[URL Curator] Failed to curate URLs for ${context.clientName}: ${errorMessage}`);

    // On failure, return all valid URLs as uncategorized with low priority
    // This allows the pipeline to continue rather than losing all URLs
    const fallbackUrls: CuratedUrl[] = uniqueUrls.map((url) => ({
      url,
      category: "other" as UrlCategory,
      priority: 3,
      description: "Uncategorized due to curation error",
    }));

    return {
      urls: fallbackUrls,
      skipped: [...invalidSkipped, { url: "(curation)", reason: `AI curation failed: ${errorMessage}` }],
    };
  }
}

export function filterUrlsByCategory(
  urls: CuratedUrl[],
  categories: UrlCategory[]
): CuratedUrl[] {
  return urls.filter((url) => categories.includes(url.category));
}

export function getTopUrls(urls: CuratedUrl[], count: number): CuratedUrl[] {
  return urls.slice(0, count);
}

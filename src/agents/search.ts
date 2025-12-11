import { generateWithGrounding } from "../services/ai.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import type { DiscoveredClient, SearchResult, ProgressCallback } from "../types/index.ts";

// Custom error for search failures
export class SearchError extends Error {
  public override readonly cause?: Error;
  public readonly clientId?: string;

  constructor(
    message: string,
    cause?: Error,
    clientId?: string
  ) {
    super(message);
    this.name = "SearchError";
    this.cause = cause;
    this.clientId = clientId;
  }
}

const SEARCH_SYSTEM_PROMPT = `You are a research agent gathering information about a business for sales outreach.

Your goal is to find:
1. LinkedIn profiles of the business and its key people (owners, managers, executives)
2. The company's official website and key pages (about, team, contact, services)
3. Recent news articles or press releases about the company
4. Review sites with customer feedback (Google, Yelp, industry-specific)
5. Any other relevant information that could help with sales outreach

Be thorough but focused on this specific business.`;

export async function searchForClient(
  client: DiscoveredClient,
  salesPitch: string,
  onProgress?: ProgressCallback
): Promise<SearchResult> {
  // Validate inputs
  if (!client) {
    throw new SearchError("Client is required for search");
  }
  if (!client.name || client.name.trim().length === 0) {
    throw new SearchError("Client name is required", undefined, client.id);
  }
  if (!salesPitch || salesPitch.trim().length === 0) {
    console.warn(`[Search] Empty sales pitch for ${client.name}, using default`);
    salesPitch = "business services";
  }

  const queries = [
    `${client.name} ${client.town} ${client.state} LinkedIn`,
    `${client.name} ${client.town} reviews`,
    `${client.name} ${client.town} news ${new Date().getFullYear()}`,
  ];

  if (client.website && client.website.trim().length > 0) {
    queries.push(`site:${client.website}`);
  }

  const allUrls: string[] = [];
  const allQueries: string[] = [];
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < queries.length; i++) {
    const query = queries[i];

    // Emit progress for each search query
    onProgress?.({
      clientId: client.id,
      clientName: client.name,
      town: client.town,
      step: "searching",
      message: `Running search ${i + 1}/${queries.length}: ${query.slice(0, 50)}...`,
    });

    try {
      const result = await generateWithGrounding({
        system: SEARCH_SYSTEM_PROMPT,
        prompt: `Search for information about "${client.name}" located in ${client.town}, ${client.state}.

Search query: "${query}"

Context for research:
- Business type: This is likely a business relevant to: ${salesPitch}
- Known website: ${client.website ?? "Unknown"}
- Known address: ${client.address ?? "Unknown"}
- Known phone: ${client.phone ?? "Unknown"}

Find and list all relevant URLs from the search results. Include:
- LinkedIn profiles (company and individuals)
- Official website pages
- News articles
- Review pages
- Any other relevant sources

List each URL you find.`,
      });

      // Track token usage
      tokenTracker.track({
        model: "gemini-2.5-flash",
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        operation: "search",
        clientId: client.id,
      });

      successCount++;

      // Validate sources before adding
      if (Array.isArray(result.sources)) {
        allUrls.push(...result.sources);
      }
      allQueries.push(query);

      // Extract URLs from text safely
      if (result.text && result.text.length > 0) {
        try {
          const urlMatches = result.text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/g);
          if (urlMatches) {
            allUrls.push(...urlMatches);
          }
        } catch (regexError) {
          console.warn(`[Search] Regex failed for ${client.name}:`, regexError);
        }
      }
    } catch (error) {
      errorCount++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[Search] Query "${query}" failed for ${client.name}: ${errorMessage}`);
    }
  }

  // Log summary
  if (errorCount > 0) {
    console.warn(`[Search] ${client.name}: ${successCount}/${queries.length} queries succeeded, ${errorCount} failed`);
  }

  // Filter and validate URLs
  const uniqueUrls = [...new Set(allUrls)].filter((url) => {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  });

  return {
    urls: uniqueUrls,
    queries: allQueries,
  };
}

import { z } from "zod";
import { generateWithGrounding, generateObjectWithRetry } from "../services/ai.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import { slugify } from "../utils.ts";
import type { DiscoveredClient, DiscoveryResult } from "../types/index.ts";

// Custom error for discovery failures
export class DiscoveryError extends Error {
  public override readonly cause?: Error;
  public readonly town?: string;

  constructor(
    message: string,
    cause?: Error,
    town?: string
  ) {
    super(message);
    this.name = "DiscoveryError";
    this.cause = cause;
    this.town = town;
  }
}

const discoveredBusinessSchema = z.object({
  businesses: z.array(
    z.object({
      name: z.string().describe("Business name"),
      address: z.string().optional().describe("Full address if found"),
      phone: z.string().optional().describe("Phone number if found"),
      website: z.string().optional().describe("Website URL if found"),
    })
  ),
});

const DISCOVERY_SYSTEM_PROMPT = `You are a business discovery agent. Your task is to find real businesses in a specific market and location.

IMPORTANT:
- Only return REAL businesses that exist
- Do not make up or fabricate business names
- Include as much detail as you can find (address, phone, website)
- Focus on finding businesses that match the market/industry specified
- Return an empty array if no businesses are found`;

export async function discoverClientsInTown(
  town: string,
  state: string,
  market: string
): Promise<DiscoveryResult> {
  // Validate inputs
  if (!town || town.trim().length === 0) {
    throw new DiscoveryError("Town name is required", undefined, town);
  }
  if (!state || state.trim().length === 0) {
    throw new DiscoveryError("State is required", undefined, town);
  }
  if (!market || market.trim().length === 0) {
    throw new DiscoveryError("Market is required", undefined, town);
  }

  const searchQuery = `${market} in ${town}, ${state}`;

  let text: string;
  let sources: string[];

  try {
    const result = await generateWithGrounding({
      system: DISCOVERY_SYSTEM_PROMPT,
      prompt: `Search for and list all ${market} businesses in ${town}, ${state}.

For each business found, provide:
- Business name
- Address (if available)
- Phone number (if available)
- Website URL (if available)

Search query to use: "${searchQuery}"

Return the information in a structured format.`,
    });
    text = result.text;
    sources = result.sources;

    // Track token usage
    tokenTracker.track({
      model: "gemini-2.5-flash",
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      operation: "discovery",
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Discovery] Grounding search failed for ${town}, ${state}: ${errorMessage}`);
    throw new DiscoveryError(
      `Failed to search for businesses in ${town}`,
      error instanceof Error ? error : undefined,
      town
    );
  }

  // Validate search returned something
  if (!text || text.trim().length === 0) {
    console.warn(`[Discovery] Empty search result for ${town}, ${state}`);
    return { clients: [], rawResponse: "" };
  }

  let parsed;
  try {
    const parseResult = await generateObjectWithRetry({
      prompt: `Extract the business information from this search result into a structured format:

${text}

Extract all businesses mentioned with their details.`,
      schema: discoveredBusinessSchema,
      schemaName: "DiscoveredBusinesses",
      schemaDescription: "List of businesses discovered in the search",
    });
    parsed = parseResult.object;

    // Track token usage for parsing
    tokenTracker.track({
      model: "gemini-2.5-flash",
      promptTokens: parseResult.usage.promptTokens,
      completionTokens: parseResult.usage.completionTokens,
      operation: "discovery",
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Discovery] Failed to parse businesses for ${town}, ${state}: ${errorMessage}`);
    // Return empty result instead of throwing - allows pipeline to continue
    return { clients: [], rawResponse: text };
  }

  // Validate parsed results
  if (!parsed.businesses || !Array.isArray(parsed.businesses)) {
    console.warn(`[Discovery] Invalid business data returned for ${town}, ${state}`);
    return { clients: [], rawResponse: text };
  }

  const clients: DiscoveredClient[] = [];

  for (const business of parsed.businesses) {
    // Skip businesses without names
    if (!business.name || business.name.trim().length === 0) {
      console.warn(`[Discovery] Skipping business without name in ${town}`);
      continue;
    }

    try {
      clients.push({
        id: slugify(`${business.name}-${town}`),
        name: business.name.trim(),
        town,
        state,
        address: business.address?.trim(),
        phone: business.phone?.trim(),
        website: business.website?.trim(),
        sourceUrl: sources[0] ?? `search:${searchQuery}`,
      });
    } catch (error) {
      console.warn(`[Discovery] Failed to process business "${business.name}":`, error);
    }
  }

  return {
    clients,
    rawResponse: text,
  };
}

export async function discoverAllClients(
  towns: string[],
  state: string,
  market: string,
  onProgress?: (status: { town: string; found: number; total: number }) => void,
  maxClients?: number
): Promise<DiscoveredClient[]> {
  // Validate inputs
  if (!Array.isArray(towns) || towns.length === 0) {
    console.warn("[Discovery] No towns provided for discovery");
    return [];
  }
  if (!state || state.trim().length === 0) {
    throw new DiscoveryError("State is required for discovery");
  }
  if (!market || market.trim().length === 0) {
    throw new DiscoveryError("Market is required for discovery");
  }

  const allClients: DiscoveredClient[] = [];
  const seenIds = new Set<string>();
  let errorCount = 0;
  const maxConsecutiveErrors = 5;
  let consecutiveErrors = 0;

  for (let i = 0; i < towns.length; i++) {
    const town = towns[i];
    if (!town || town.trim().length === 0) {
      console.warn(`[Discovery] Skipping empty town at index ${i}`);
      continue;
    }

    // Stop early if we've hit the client limit
    if (maxClients && maxClients > 0 && allClients.length >= maxClients) {
      console.log(`[Discovery] Reached max clients limit (${maxClients}), stopping discovery`);
      break;
    }

    // Stop if too many consecutive errors (likely API issue)
    if (consecutiveErrors >= maxConsecutiveErrors) {
      console.error(`[Discovery] Too many consecutive errors (${maxConsecutiveErrors}), stopping discovery`);
      break;
    }

    try {
      const result = await discoverClientsInTown(town, state, market);
      consecutiveErrors = 0; // Reset on success

      for (const client of result.clients) {
        if (!seenIds.has(client.id)) {
          seenIds.add(client.id);
          allClients.push(client);

          // Stop if we've hit the limit
          if (maxClients && maxClients > 0 && allClients.length >= maxClients) {
            break;
          }
        }
      }

      onProgress?.({
        town,
        found: result.clients.length,
        total: allClients.length,
      });
    } catch (error) {
      errorCount++;
      consecutiveErrors++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[Discovery] Error in ${town} (${errorCount} total errors): ${errorMessage}`);

      // Still report progress even on error
      onProgress?.({
        town,
        found: 0,
        total: allClients.length,
      });
    }
  }

  if (errorCount > 0) {
    console.warn(`[Discovery] Completed with ${errorCount} errors across ${towns.length} towns`);
  }

  return allClients;
}

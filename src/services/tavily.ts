import { config } from "../config.ts";
import { retryWithBackoff } from "../utils.ts";
import type { ExtractResult } from "../types/index.ts";

// Custom error class for Tavily service errors
export class TavilyServiceError extends Error {
  public override readonly cause?: Error;
  public readonly isRetryable: boolean;
  public readonly statusCode?: number;

  constructor(
    message: string,
    cause?: Error,
    isRetryable: boolean = true,
    statusCode?: number
  ) {
    super(message);
    this.name = "TavilyServiceError";
    this.cause = cause;
    this.isRetryable = isRetryable;
    this.statusCode = statusCode;
  }
}

interface TavilyExtractResponse {
  results: Array<{
    url: string;
    raw_content: string;
  }>;
  failed_results?: Array<{
    url: string;
    error: string;
  }>;
}

// Validate the response structure from Tavily API
function isValidTavilyResponse(data: unknown): data is TavilyExtractResponse {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.results)) {
    return false;
  }
  // Validate each result has required fields
  for (const result of obj.results) {
    if (
      typeof result !== "object" ||
      result === null ||
      typeof (result as Record<string, unknown>).url !== "string" ||
      typeof (result as Record<string, unknown>).raw_content !== "string"
    ) {
      return false;
    }
  }
  return true;
}

// Validate URL format
function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// Default timeout for Tavily API requests (30 seconds)
const DEFAULT_TIMEOUT_MS = 30000;

class TavilyClient {
  private apiKey: string;
  private baseUrl = "https://api.tavily.com";
  private timeoutMs: number;

  constructor(apiKey: string, timeoutMs: number = DEFAULT_TIMEOUT_MS) {
    // Validate API key at construction
    if (!apiKey || apiKey.trim().length === 0) {
      throw new TavilyServiceError(
        "Tavily API key is not configured. Set TAVILY_API_KEY environment variable.",
        undefined,
        false
      );
    }
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
  }

  async extract(urls: string[]): Promise<ExtractResult[]> {
    if (urls.length === 0) {
      return [];
    }

    // Filter and validate URLs
    const validUrls: string[] = [];
    const invalidResults: ExtractResult[] = [];

    for (const url of urls) {
      if (!url || typeof url !== "string" || url.trim().length === 0) {
        invalidResults.push({
          url: url || "(empty)",
          content: "",
          error: "Invalid URL: empty or not a string",
        });
      } else if (!isValidUrl(url)) {
        invalidResults.push({
          url,
          content: "",
          error: "Invalid URL format",
        });
      } else {
        validUrls.push(url);
      }
    }

    if (validUrls.length === 0) {
      console.warn("[Tavily] No valid URLs to extract");
      return invalidResults;
    }

    const batches: string[][] = [];
    for (let i = 0; i < validUrls.length; i += config.maxUrlsPerExtract) {
      batches.push(validUrls.slice(i, i + config.maxUrlsPerExtract));
    }

    const results: ExtractResult[] = [...invalidResults];

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];
      if (!batch || batch.length === 0) continue;

      try {
        const batchResults = await this.extractBatch(batch);
        results.push(...batchResults);
      } catch (error) {
        // Log batch failure but continue with other batches
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(
          `[Tavily] Batch ${batchIndex + 1}/${batches.length} failed: ${errorMessage}`
        );

        // Add failed results for all URLs in this batch
        for (const url of batch) {
          results.push({
            url,
            content: "",
            error: `Batch extraction failed: ${errorMessage}`,
          });
        }
      }
    }

    return results;
  }

  private async extractBatch(urls: string[]): Promise<ExtractResult[]> {
    return retryWithBackoff(
      async () => {
        // Create AbortController for timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

        let response: Response;
        try {
          response = await fetch(`${this.baseUrl}/extract`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              api_key: this.apiKey,
              urls,
            }),
            signal: controller.signal,
          });
        } catch (fetchError) {
          clearTimeout(timeoutId);
          if (fetchError instanceof Error && fetchError.name === "AbortError") {
            throw new TavilyServiceError(
              `Request timed out after ${this.timeoutMs}ms`,
              fetchError,
              true
            );
          }
          throw new TavilyServiceError(
            `Network error: ${fetchError instanceof Error ? fetchError.message : String(fetchError)}`,
            fetchError instanceof Error ? fetchError : undefined,
            true
          );
        } finally {
          clearTimeout(timeoutId);
        }

        // Handle HTTP errors with specific error types
        if (!response.ok) {
          let errorText: string;
          try {
            errorText = await response.text();
          } catch {
            errorText = "Unable to read error response";
          }

          const isRetryable = response.status >= 500 || response.status === 429;
          throw new TavilyServiceError(
            `Tavily API error: ${response.status} - ${errorText}`,
            undefined,
            isRetryable,
            response.status
          );
        }

        // Parse JSON with error handling
        let data: unknown;
        try {
          data = await response.json();
        } catch (parseError) {
          throw new TavilyServiceError(
            "Failed to parse Tavily API response as JSON",
            parseError instanceof Error ? parseError : undefined,
            true
          );
        }

        // Validate response structure
        if (!isValidTavilyResponse(data)) {
          throw new TavilyServiceError(
            "Invalid response structure from Tavily API",
            undefined,
            true
          );
        }

        const results: ExtractResult[] = [];

        for (const result of data.results) {
          // Validate content is not empty
          const content = result.raw_content?.trim() || "";
          results.push({
            url: result.url,
            content,
            ...(content.length === 0 && { error: "Empty content returned" }),
          });
        }

        if (data.failed_results) {
          for (const failed of data.failed_results) {
            results.push({
              url: failed.url,
              content: "",
              error: failed.error || "Unknown extraction error",
            });
          }
        }

        return results;
      },
      {
        attempts: config.retryAttempts,
        delayMs: config.retryDelayMs,
        onRetry: (attempt, error, isRateLimit) => {
          console.warn(
            `[Tavily] Retry ${attempt}/${config.retryAttempts} for extractBatch (${urls.length} URLs): ${error.message}${isRateLimit ? " (rate limit)" : ""}`
          );
        },
      }
    );
  }
}

export const tavily = new TavilyClient(config.tavilyApiKey);

export async function extractUrls(urls: string[]): Promise<ExtractResult[]> {
  return tavily.extract(urls);
}

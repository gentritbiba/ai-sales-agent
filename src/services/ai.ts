import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { GoogleGenerativeAIProviderMetadata } from "@ai-sdk/google";
import { generateText, generateObject } from "ai";
import type { Schema } from "zod";
import { config } from "../config.ts";
import { retryWithBackoff } from "../utils.ts";

// Usage info returned from AI calls
export interface AIUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

// Validate API key at initialization
if (!config.googleApiKey || config.googleApiKey.trim().length === 0) {
  throw new Error(
    "Google API key is not configured. Set GOOGLE_GENERATIVE_AI_API_KEY environment variable."
  );
}

const google = createGoogleGenerativeAI({
  apiKey: config.googleApiKey,
});

export const geminiFlash = google("gemini-2.5-flash");
export const geminiFlashLite = google("gemini-2.5-flash-lite");
export const gemini3Pro = google("gemini-3-pro-preview");

// Custom error class for AI service errors
export class AIServiceError extends Error {
  public readonly isRetryable: boolean;
  public override readonly cause?: Error;

  constructor(
    message: string,
    cause?: Error,
    isRetryable: boolean = true
  ) {
    super(message);
    this.name = "AIServiceError";
    this.cause = cause;
    this.isRetryable = isRetryable;
  }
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

export async function generateWithRetry(options: {
  model?: ReturnType<typeof google>;
  system?: string;
  prompt: string;
}): Promise<{ text: string; usage: AIUsage }> {
  const { model = geminiFlash, system, prompt } = options;

  if (!prompt || prompt.trim().length === 0) {
    throw new AIServiceError("Prompt cannot be empty", undefined, false);
  }

  return retryWithBackoff(
    async () => {
      const result = await generateText({
        model,
        system,
        prompt,
      });

      // Validate response
      if (!result.text || result.text.trim().length === 0) {
        throw new AIServiceError(
          "AI returned empty response",
          undefined,
          true
        );
      }

      const usage: AIUsage = {
        promptTokens: result.usage?.promptTokens ?? 0,
        completionTokens: result.usage?.completionTokens ?? 0,
        totalTokens: result.usage?.totalTokens ?? 0,
      };

      return { text: result.text, usage };
    },
    {
      attempts: config.retryAttempts,
      delayMs: config.retryDelayMs,
      onRetry: (attempt, error, isRateLimit) => {
        console.warn(
          `[AI Service] Retry ${attempt}/${config.retryAttempts} for generateWithRetry: ${error.message}${isRateLimit ? " (rate limit)" : ""}`
        );
      },
    }
  );
}

export async function generateObjectWithRetry<T>(options: {
  model?: ReturnType<typeof google>;
  system?: string;
  prompt: string;
  schema: Schema<T>;
  schemaName?: string;
  schemaDescription?: string;
}): Promise<{ object: T; usage: AIUsage }> {
  const {
    model = geminiFlash,
    system,
    prompt,
    schema,
    schemaName,
    schemaDescription,
  } = options;

  if (!prompt || prompt.trim().length === 0) {
    throw new AIServiceError("Prompt cannot be empty", undefined, false);
  }

  return retryWithBackoff(
    async () => {
      const result = await generateObject({
        model,
        system,
        prompt,
        schema,
        schemaName,
        schemaDescription,
      });

      // Validate response exists
      if (result.object === null || result.object === undefined) {
        throw new AIServiceError(
          "AI returned null/undefined object",
          undefined,
          true
        );
      }

      const usage: AIUsage = {
        promptTokens: result.usage?.promptTokens ?? 0,
        completionTokens: result.usage?.completionTokens ?? 0,
        totalTokens: result.usage?.totalTokens ?? 0,
      };

      return { object: result.object, usage };
    },
    {
      attempts: config.retryAttempts,
      delayMs: config.retryDelayMs,
      onRetry: (attempt, error, isRateLimit) => {
        console.warn(
          `[AI Service] Retry ${attempt}/${config.retryAttempts} for generateObjectWithRetry (${schemaName || "unknown"}): ${error.message}${isRateLimit ? " (rate limit)" : ""}`
        );
      },
    }
  );
}

export async function generateWithGrounding(options: {
  system?: string;
  prompt: string;
}): Promise<{ text: string; sources: string[]; usage: AIUsage }> {
  const { system, prompt } = options;

  if (!prompt || prompt.trim().length === 0) {
    throw new AIServiceError("Prompt cannot be empty", undefined, false);
  }

  return retryWithBackoff(
    async () => {
      const result = await generateText({
        model: google("gemini-2.5-flash"),
        system,
        prompt,
        tools: {
          google_search: google.tools.googleSearch({}),
        },
      });

      // Validate response
      if (!result.text || result.text.trim().length === 0) {
        throw new AIServiceError(
          "AI returned empty response from grounded search",
          undefined,
          true
        );
      }

      const sources: string[] = [];

      // Safely extract sources from the provider metadata
      try {
        const metadata = result.providerMetadata?.google as
          | GoogleGenerativeAIProviderMetadata
          | undefined;

        if (metadata?.groundingMetadata) {
          const groundingMeta = metadata.groundingMetadata as Record<
            string,
            unknown
          >;

          // Extract from groundingChunks
          if (Array.isArray(groundingMeta.groundingChunks)) {
            for (const chunk of groundingMeta.groundingChunks) {
              if (
                typeof chunk === "object" &&
                chunk !== null &&
                "web" in chunk
              ) {
                const web = (chunk as { web?: { uri?: string } }).web;
                if (web?.uri && isValidUrl(web.uri)) {
                  sources.push(web.uri);
                }
              }
            }
          }
        }
      } catch (metadataError) {
        // Log but don't fail - metadata extraction is best-effort
        console.warn(
          "[AI Service] Error extracting grounding metadata:",
          metadataError
        );
      }

      // Also try to extract URLs from the text itself as fallback
      try {
        const urlMatches = result.text.match(
          /https?:\/\/[^\s<>"{}|\\^`[\]]+/g
        );
        if (urlMatches) {
          for (const url of urlMatches) {
            if (isValidUrl(url)) {
              sources.push(url);
            }
          }
        }
      } catch (regexError) {
        // Regex shouldn't fail, but handle it
        console.warn("[AI Service] Error extracting URLs from text:", regexError);
      }

      const usage: AIUsage = {
        promptTokens: result.usage?.promptTokens ?? 0,
        completionTokens: result.usage?.completionTokens ?? 0,
        totalTokens: result.usage?.totalTokens ?? 0,
      };

      return { text: result.text, sources: [...new Set(sources)], usage };
    },
    {
      attempts: config.retryAttempts,
      delayMs: config.retryDelayMs,
      onRetry: (attempt, error, isRateLimit) => {
        console.warn(
          `[AI Service] Retry ${attempt}/${config.retryAttempts} for generateWithGrounding: ${error.message}${isRateLimit ? " (rate limit)" : ""}`
        );
      },
    }
  );
}

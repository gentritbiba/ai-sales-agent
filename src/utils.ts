import { mkdir } from "fs/promises";
import slugifyLib from "slugify";

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function generateRunId(market: string): string {
  const date = new Date().toISOString().split("T")[0];
  const slug = slugify(market);
  return `${date}-${slug}`;
}

export function slugify(text: string): string {
  return slugifyLib(text, { lower: true, strict: true });
}

// Check if error is a rate limit error
function isRateLimitError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return (
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("quota") ||
    message.includes("resource exhausted")
  );
}

export interface RetryOptions {
  attempts?: number;
  delayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number; // Timeout per attempt
  onRetry?: (attempt: number, error: Error, isRateLimit: boolean) => void;
}

// Promise with timeout
export function withTimeout<T>(promise: Promise<T>, ms: number, message = "Operation timed out"): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  attemptsOrOptions: number | RetryOptions = 3,
  delayMs: number = 1000
): Promise<T> {
  // Support both old signature and new options object
  const options: RetryOptions =
    typeof attemptsOrOptions === "number"
      ? { attempts: attemptsOrOptions, delayMs }
      : attemptsOrOptions;

  const attempts = options.attempts ?? 3;
  const baseDelay = options.delayMs ?? 1000;
  const maxDelay = options.maxDelayMs ?? 30000;
  const timeoutMs = options.timeoutMs; // undefined = no timeout

  if (attempts < 1) {
    throw new Error("retryWithBackoff: attempts must be at least 1");
  }

  let lastError: Error | undefined;

  for (let i = 0; i < attempts; i++) {
    try {
      const promise = fn();
      // Apply timeout if specified
      const result = timeoutMs ? await withTimeout(promise, timeoutMs) : await promise;
      return result;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const isRateLimit = isRateLimitError(lastError);

      // Log retry attempt
      if (options.onRetry) {
        options.onRetry(i + 1, lastError, isRateLimit);
      }

      if (i < attempts - 1) {
        // Use longer delay for rate limits
        let delay = baseDelay * Math.pow(2, i);
        if (isRateLimit) {
          delay = Math.max(delay, 5000) * 2; // At least 10s for rate limits
        }
        delay = Math.min(delay, maxDelay);

        await sleep(delay);
      }
    }
  }

  throw lastError;
}

export async function ensureDir(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
}

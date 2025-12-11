export const config = {
  googleApiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? "",
  tavilyApiKey: process.env.TAVILY_API_KEY ?? "",

  defaultConcurrency: 5,
  maxUrlsPerExtract: 20,
  retryAttempts: 3,
  retryDelayMs: 1000,
} as const;

export function validateConfig(): void {
  if (!config.googleApiKey) {
    throw new Error(
      "GOOGLE_GENERATIVE_AI_API_KEY is required. Get one at https://aistudio.google.com/apikey"
    );
  }
  if (!config.tavilyApiKey) {
    throw new Error(
      "TAVILY_API_KEY is required. Get one at https://tavily.com/"
    );
  }
}

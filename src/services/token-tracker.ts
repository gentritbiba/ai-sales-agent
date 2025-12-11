/**
 * Token usage tracking and cost calculation for LLM calls.
 * Tracks usage by model, operation, and client for cost analysis.
 */

// Model pricing per 1M tokens (from Google Cloud Vertex AI pricing)
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "gemini-2.5-flash": { input: 0.30, output: 2.50 },
  "gemini-2.5-flash-lite": { input: 0.10, output: 0.40 },
  "gemini-3-pro-preview": { input: 2.00, output: 12.00 },
};

// Default pricing for unknown models
const DEFAULT_PRICING = { input: 0.30, output: 2.50 };

export interface TokenUsage {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
  operation: string;
  clientId?: string;
  timestamp: string;
}

export interface TokenSummary {
  byModel: Record<string, { inputTokens: number; outputTokens: number; totalTokens: number; cost: number }>;
  byOperation: Record<string, { inputTokens: number; outputTokens: number; totalTokens: number; cost: number }>;
  byClient: Record<string, { inputTokens: number; outputTokens: number; totalTokens: number; cost: number }>;
  total: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cost: number;
  };
}

export type OperationType =
  | "discovery"
  | "search"
  | "url-curator"
  | "analyzer"
  | "email-writer";

/**
 * Calculate cost for token usage
 */
export function calculateCost(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const pricing = MODEL_PRICING[model] || DEFAULT_PRICING;
  const inputCost = (promptTokens / 1_000_000) * pricing.input;
  const outputCost = (completionTokens / 1_000_000) * pricing.output;
  return inputCost + outputCost;
}

/**
 * Get model name from model ID or object
 */
export function getModelName(model: unknown): string {
  if (typeof model === "string") {
    return model;
  }
  if (model && typeof model === "object" && "modelId" in model) {
    return (model as { modelId: string }).modelId;
  }
  return "unknown";
}

class TokenTracker {
  private usages: TokenUsage[] = [];

  /**
   * Track a token usage event
   */
  track(params: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    operation: OperationType;
    clientId?: string;
  }): TokenUsage {
    const { model, promptTokens, completionTokens, operation, clientId } = params;

    const cost = calculateCost(model, promptTokens, completionTokens);

    const usage: TokenUsage = {
      model,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      cost,
      operation,
      clientId,
      timestamp: new Date().toISOString(),
    };

    this.usages.push(usage);
    return usage;
  }

  /**
   * Get summary of all token usage
   */
  getSummary(): TokenSummary {
    const summary: TokenSummary = {
      byModel: {},
      byOperation: {},
      byClient: {},
      total: { inputTokens: 0, outputTokens: 0, totalTokens: 0, cost: 0 },
    };

    for (const usage of this.usages) {
      // By model
      if (!summary.byModel[usage.model]) {
        summary.byModel[usage.model] = { inputTokens: 0, outputTokens: 0, totalTokens: 0, cost: 0 };
      }
      summary.byModel[usage.model].inputTokens += usage.promptTokens;
      summary.byModel[usage.model].outputTokens += usage.completionTokens;
      summary.byModel[usage.model].totalTokens += usage.totalTokens;
      summary.byModel[usage.model].cost += usage.cost;

      // By operation
      if (!summary.byOperation[usage.operation]) {
        summary.byOperation[usage.operation] = { inputTokens: 0, outputTokens: 0, totalTokens: 0, cost: 0 };
      }
      summary.byOperation[usage.operation].inputTokens += usage.promptTokens;
      summary.byOperation[usage.operation].outputTokens += usage.completionTokens;
      summary.byOperation[usage.operation].totalTokens += usage.totalTokens;
      summary.byOperation[usage.operation].cost += usage.cost;

      // By client (if applicable)
      if (usage.clientId) {
        if (!summary.byClient[usage.clientId]) {
          summary.byClient[usage.clientId] = { inputTokens: 0, outputTokens: 0, totalTokens: 0, cost: 0 };
        }
        summary.byClient[usage.clientId].inputTokens += usage.promptTokens;
        summary.byClient[usage.clientId].outputTokens += usage.completionTokens;
        summary.byClient[usage.clientId].totalTokens += usage.totalTokens;
        summary.byClient[usage.clientId].cost += usage.cost;
      }

      // Total
      summary.total.inputTokens += usage.promptTokens;
      summary.total.outputTokens += usage.completionTokens;
      summary.total.totalTokens += usage.totalTokens;
      summary.total.cost += usage.cost;
    }

    return summary;
  }

  /**
   * Get usage for a specific client
   */
  getClientUsage(clientId: string): TokenUsage[] {
    return this.usages.filter((u) => u.clientId === clientId);
  }

  /**
   * Get all usage records
   */
  getAllUsage(): TokenUsage[] {
    return [...this.usages];
  }

  /**
   * Reset tracker (for new runs)
   */
  reset(): void {
    this.usages = [];
  }
}

// Singleton instance
export const tokenTracker = new TokenTracker();

export interface RunConfig {
  state: string;
  market: string;
  salesPitch: string;
  concurrency: number;
}

// Per-client detailed status
export type ClientStep =
  | "queued"
  | "searching"
  | "curating"
  | "extracting"
  | "analyzing-people"
  | "analyzing-company"
  | "analyzing-context"
  | "writing-email"
  | "complete"
  | "error";

export interface ClientProgress {
  clientId: string;
  clientName: string;
  town: string;
  step: ClientStep;
  message?: string;
  urlsFound?: number;
  urlsCurated?: number;
  urlsExtracted?: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

// Activity log entry
export interface ActivityLogEntry {
  timestamp: string;
  type: "info" | "success" | "warning" | "error" | "progress";
  clientId?: string;
  clientName?: string;
  message: string;
  details?: string;
}

// Token usage types
export interface TokenUsageBreakdown {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
}

export interface TokenSummary {
  byModel: Record<string, TokenUsageBreakdown>;
  byOperation: Record<string, TokenUsageBreakdown>;
  byClient: Record<string, TokenUsageBreakdown>;
  total: TokenUsageBreakdown;
}

export interface RunStatus {
  id: string;
  config: RunConfig;
  phase: "idle" | "discovery" | "research" | "compilation" | "complete" | "error";
  progress: {
    totalClients: number;
    completedClients: number;
    currentClient?: string;
    currentStep?: string;
    // Discovery phase details
    townsSearched?: number;
    totalTowns?: number;
    currentTown?: string;
  };
  // Detailed per-client progress
  clientProgress: Record<string, ClientProgress>;
  // Activity log
  activityLog: ActivityLogEntry[];
  // Token usage
  tokenUsage?: TokenSummary;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface ClientResearch {
  client: {
    id: string;
    name: string;
    town: string;
    state: string;
    address?: string;
    phone?: string;
    website?: string;
  };
  sources: string[];
  people: {
    contacts: Array<{
      name: string;
      title: string;
      linkedIn?: string;
      email?: string;
    }>;
    rawFindings: string;
  };
  company: {
    description: string;
    services: string[];
    size?: string;
    founded?: string;
    reviews?: {
      rating: number;
      count: number;
      highlights: string[];
    };
    rawFindings: string;
  };
  context: {
    recentNews: string[];
    industryTrends: string[];
    painPoints: string[];
    rawFindings: string;
  };
  email: {
    subject: string;
    body: string;
    warnings: string[];
  };
}

export interface RunResult {
  id: string;
  config: RunConfig;
  summary: {
    totalClients: number;
    clientsResearched: number;
    emailsGenerated: number;
    emailsWithWarnings: number;
  };
  clients: ClientResearch[];
  completedAt: string;
}

export const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana",
  "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York",
  "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
  "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
  "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
  "West Virginia", "Wisconsin", "Wyoming"
] as const;

// Progress event types for CLI -> API communication
export type ProgressStep =
  | "searching"
  | "curating"
  | "extracting"
  | "analyzing-people"
  | "analyzing-company"
  | "analyzing-context"
  | "analyzing"
  | "writing-email"
  | "complete";

export interface ProgressEvent {
  type: "discovery" | "client" | "log" | "phase" | "complete" | "error" | "tokens" | "result";
  timestamp: string;
  data: Record<string, unknown>;
}

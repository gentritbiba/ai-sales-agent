// User Input
export interface SalesAgentInput {
  state: string;
  market: string;
  salesPitch: string;
  concurrency?: number;
  outputDir?: string;
  fresh?: boolean;
  maxTowns?: number;      // Limit number of towns to search (for testing)
  maxClients?: number;    // Limit total number of clients to research (for testing)
  towns?: string[];       // Specific towns to search (if empty, search all towns in state)
}

// Phase 1 Output: Client Discovery
export interface DiscoveredClient {
  id: string;
  name: string;
  town: string;
  state: string;
  address?: string;
  phone?: string;
  website?: string;
  sourceUrl: string;
}

// Contact Information
export interface PersonContact {
  name: string;
  title: string;
  linkedIn?: string;
  email?: string;
}

// People Research Results
export interface PeopleResearch {
  contacts: PersonContact[];
  rawFindings: string;
}

// Company Research Results
export interface CompanyResearch {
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
}

// Context Research Results
export interface ContextResearch {
  recentNews: string[];
  industryTrends: string[];
  painPoints: string[];
  rawFindings: string;
}

// Email Draft
export interface EmailDraft {
  subject: string;
  body: string;
  warnings: string[];
}

// Complete Client Research
export interface ClientResearch {
  client: DiscoveredClient;
  sources: string[];
  people: PeopleResearch;
  company: CompanyResearch;
  context: ContextResearch;
  email: EmailDraft;
}

// URL Curation Types
export type UrlCategory =
  | "linkedin-person"
  | "linkedin-company"
  | "website"
  | "news"
  | "reviews"
  | "other";

export interface CuratedUrl {
  url: string;
  category: UrlCategory;
  priority: number;
  description: string;
}

export interface CurationResult {
  urls: CuratedUrl[];
  skipped: Array<{ url: string; reason: string }>;
}

// Run State for Checkpointing
export type RunPhase = "discovery" | "research" | "compilation" | "complete";

export interface RunError {
  clientId?: string;
  error: string;
  timestamp: string;
}

export interface RunState {
  id: string;
  input: SalesAgentInput;
  startedAt: string;
  phase: RunPhase;
  clients: DiscoveredClient[];
  completedClientIds: string[];
  errors: RunError[];
}

// Progress Callback Types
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

export interface ProgressUpdate {
  clientId: string;
  clientName: string;
  town: string;
  step: ProgressStep;
  message?: string;
  // Detailed metrics
  urlsFound?: number;
  urlsCurated?: number;
  urlsExtracted?: number;
}

export type ProgressCallback = (update: ProgressUpdate) => void;

// Structured progress output for UI consumption (JSON lines format)
export interface ProgressEvent {
  type: "discovery" | "client" | "log" | "phase" | "complete" | "error" | "tokens" | "result";
  timestamp: string;
  data: DiscoveryProgressData | ClientProgressData | LogData | PhaseData | CompleteData | ErrorData | TokenSummaryData | ClientResultData;
}

// Client research result data (emitted when a client completes)
export interface ClientResultData {
  clientId: string;
  research: ClientResearch;
}

export interface DiscoveryProgressData {
  currentTown: string;
  townsSearched: number;
  totalTowns: number;
  clientsFound: number;
}

export interface ClientProgressData {
  clientId: string;
  clientName: string;
  town: string;
  step: ProgressStep;
  message: string;
  urlsFound?: number;
  urlsCurated?: number;
  urlsExtracted?: number;
}

export interface LogData {
  level: "info" | "success" | "warning" | "error";
  message: string;
  clientId?: string;
  clientName?: string;
  details?: string;
}

export interface PhaseData {
  phase: RunPhase;
  message: string;
}

export interface CompleteData {
  totalClients: number;
  successfulClients: number;
  failedClients: number;
}

export interface ErrorData {
  message: string;
  clientId?: string;
}

// Tavily Extract Types
export interface ExtractResult {
  url: string;
  content: string;
  error?: string;
}

// Discovery Result
export interface DiscoveryResult {
  clients: DiscoveredClient[];
  rawResponse: string;
}

// Search Result
export interface SearchResult {
  urls: string[];
  queries: string[];
}

// Token Usage Types
export interface TokenUsageBreakdown {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
}

export interface TokenSummaryData {
  byModel: Record<string, TokenUsageBreakdown>;
  byOperation: Record<string, TokenUsageBreakdown>;
  byClient: Record<string, TokenUsageBreakdown>;
  total: TokenUsageBreakdown;
}

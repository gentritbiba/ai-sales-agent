# AI Sales Agent - Implementation Plan

**Date:** 2024-12-06
**Design Doc:** [2024-12-06-ai-sales-agent-design.md](./2024-12-06-ai-sales-agent-design.md)

This plan is broken into granular phases for sequential sub-agent execution.

---

## Phase 1: Project Setup

### 1.1 Initialize Project
- [ ] Create package.json with `bun init`
- [ ] Set name to "ai-sales-agent", type to "module"
- [ ] Add description: "Automated sales research and outreach agent"

### 1.2 Install Dependencies
- [ ] Install core deps: `ai @ai-sdk/google zod`
- [ ] Install utilities: `p-limit slugify`
- [ ] Install CLI deps: `commander ora chalk`
- [ ] Install dev deps: `typescript @types/node`

### 1.3 TypeScript Configuration
- [ ] Create tsconfig.json
- [ ] Set target: ES2022, module: ESNext, moduleResolution: bundler
- [ ] Enable strict mode
- [ ] Set outDir to "dist", rootDir to "src"
- [ ] Include src/**/*

### 1.4 Environment Setup
- [ ] Create .env.example with:
  - GOOGLE_GENERATIVE_AI_API_KEY
  - TAVILY_API_KEY
- [ ] Create .gitignore (node_modules, dist, .env, output/)
- [ ] Create empty .env file

### 1.5 Create Directory Structure
- [ ] Create src/ directory
- [ ] Create src/types/ directory
- [ ] Create src/data/ directory
- [ ] Create src/services/ directory
- [ ] Create src/agents/ directory
- [ ] Create src/orchestrator/ directory
- [ ] Create src/output/ directory
- [ ] Create data/ directory (for static town data)
- [ ] Create output/ directory (for runtime output)

---

## Phase 2: Type Definitions

### 2.1 Create Core Types (src/types/index.ts)
- [ ] Define SalesAgentInput interface
  - state: string
  - market: string
  - salesPitch: string
  - concurrency?: number
  - outputDir?: string
  - fresh?: boolean

### 2.2 Define Client Types
- [ ] Define DiscoveredClient interface
  - id: string (slug)
  - name: string
  - town: string
  - state: string
  - address?: string
  - phone?: string
  - website?: string
  - sourceUrl: string

### 2.3 Define Research Types
- [ ] Define PersonContact interface
  - name: string
  - title: string
  - linkedIn?: string
  - email?: string

- [ ] Define PeopleResearch interface
  - contacts: PersonContact[]
  - rawFindings: string

- [ ] Define CompanyResearch interface
  - description: string
  - services: string[]
  - size?: string
  - founded?: string
  - reviews?: { rating: number; count: number; highlights: string[] }
  - rawFindings: string

- [ ] Define ContextResearch interface
  - recentNews: string[]
  - industryTrends: string[]
  - painPoints: string[]
  - rawFindings: string

- [ ] Define EmailDraft interface
  - subject: string
  - body: string
  - warnings: string[]

- [ ] Define ClientResearch interface
  - client: DiscoveredClient
  - sources: string[]
  - people: PeopleResearch
  - company: CompanyResearch
  - context: ContextResearch
  - email: EmailDraft

### 2.4 Define URL Curation Types
- [ ] Define CuratedUrl interface
  - url: string
  - category: 'linkedin-person' | 'linkedin-company' | 'website' | 'news' | 'reviews' | 'other'
  - priority: number
  - description: string

- [ ] Define CurationResult interface
  - urls: CuratedUrl[]
  - skipped: { url: string; reason: string }[]

### 2.5 Define Run State Types
- [ ] Define RunState interface
  - id: string
  - input: SalesAgentInput
  - startedAt: string
  - phase: 'discovery' | 'research' | 'compilation' | 'complete'
  - clients: DiscoveredClient[]
  - completedClientIds: string[]
  - errors: { clientId?: string; error: string; timestamp: string }[]

---

## Phase 3: Configuration & Utilities

### 3.1 Create Config Module (src/config.ts)
- [ ] Load environment variables
- [ ] Export GOOGLE_API_KEY with validation
- [ ] Export TAVILY_API_KEY with validation
- [ ] Export DEFAULT_CONCURRENCY = 5
- [ ] Export MAX_URLS_PER_EXTRACT = 20
- [ ] Export RETRY_ATTEMPTS = 3
- [ ] Export RETRY_DELAY_MS = 1000
- [ ] Create validateConfig() function that throws if keys missing

### 3.2 Create Utility Functions (src/utils.ts)
- [ ] Create sleep(ms: number) function
- [ ] Create generateRunId() function (format: YYYY-MM-DD-{market-slug})
- [ ] Create slugify helper (wrap slugify library)
- [ ] Create retryWithBackoff<T>(fn, attempts, delayMs) function
- [ ] Create ensureDir(path: string) function using fs.mkdir recursive

---

## Phase 4: Static Data

### 4.1 Source US Towns Data
- [ ] Create data/us-towns.json with structure:
  ```json
  {
    "states": {
      "Alabama": ["Birmingham", "Montgomery", "Huntsville", ...],
      "Alaska": ["Anchorage", "Fairbanks", ...],
      ...
    }
  }
  ```
- [ ] Include all 50 states
- [ ] Include cities/towns with population > 1,000
- [ ] Verify data has at least 10,000 total entries

### 4.2 Create Towns Data Loader (src/data/towns.ts)
- [ ] Import us-towns.json
- [ ] Create getTownsByState(state: string): string[] function
- [ ] Validate state exists, throw descriptive error if not
- [ ] Create getAllStates(): string[] function
- [ ] Export both functions

---

## Phase 5: Services Layer

### 5.1 Create AI Service (src/services/ai.ts)
- [ ] Import createGoogleGenerativeAI from @ai-sdk/google
- [ ] Import generateText, generateObject from ai
- [ ] Create google client instance with API key
- [ ] Export gemini model (gemini-1.5-flash or gemini-1.5-pro)
- [ ] Create helper: generateWithRetry() wrapping generateText with retry logic
- [ ] Create helper: generateObjectWithRetry() wrapping generateObject with retry logic

### 5.2 Create Tavily Service (src/services/tavily.ts)
- [ ] Create TavilyClient class
- [ ] Constructor takes API key
- [ ] Create extract(urls: string[]): Promise<ExtractResult[]> method
  - POST to https://api.tavily.com/extract
  - Body: { api_key, urls }
  - Handle batching if urls.length > 20
  - Return array of { url, content, error? }
- [ ] Create ExtractResult interface
- [ ] Add retry logic with exponential backoff
- [ ] Export singleton instance

---

## Phase 6: Discovery Agent

### 6.1 Create Discovery Agent (src/agents/discovery.ts)
- [ ] Import AI service and types
- [ ] Define DiscoveryResult interface: { clients: DiscoveredClient[], rawResponse: string }
- [ ] Create discoverClientsInTown(town, state, market): Promise<DiscoveryResult>
  - Build prompt for Gemini with Google Search grounding
  - Ask for businesses in "{market} in {town}, {state}"
  - Parse response to extract business names, addresses, websites
  - Generate slugified IDs for each client
  - Return structured DiscoveredClient array

### 6.2 Create Discovery Prompt Template
- [ ] System prompt explaining the task
- [ ] Request format: JSON array of businesses
- [ ] Include fields: name, address, phone, website
- [ ] Instruct to only return real businesses found via search

### 6.3 Create Batch Discovery Function
- [ ] Create discoverAllClients(towns, state, market, onProgress): Promise<DiscoveredClient[]>
- [ ] Process towns in batches (e.g., 10 at a time)
- [ ] Deduplicate clients by name + town
- [ ] Call onProgress callback with status updates
- [ ] Return aggregated client list

---

## Phase 7: URL Curator Agent

### 7.1 Create URL Curator Agent (src/agents/url-curator.ts)
- [ ] Import AI service and types
- [ ] Create curateUrls(urls: string[], context: string): Promise<CurationResult>
- [ ] Build prompt that:
  - Lists all URLs
  - Asks Gemini to categorize each URL
  - Filter out junk (aggregator sites, ads, irrelevant)
  - Rank by value for sales research
  - Return JSON with curated URLs and skipped URLs with reasons

### 7.2 Define URL Categories
- [ ] linkedin-person: Individual LinkedIn profiles
- [ ] linkedin-company: Company LinkedIn pages
- [ ] website: Official company website pages
- [ ] news: News articles, press releases
- [ ] reviews: Google reviews, Yelp, industry review sites
- [ ] other: Potentially useful but uncategorized

### 7.3 Create Curation Prompt Template
- [ ] System prompt explaining sales research context
- [ ] Include the sales pitch for relevance filtering
- [ ] Request JSON output with categories and priorities
- [ ] Define priority scale 1-10 (10 = most valuable)

---

## Phase 8: Main Search Agent

### 8.1 Create Search Agent (src/agents/search.ts)
- [ ] Import AI service and types
- [ ] Define SearchResult interface: { urls: string[], queries: string[] }
- [ ] Create searchForClient(client: DiscoveredClient, salesPitch: string): Promise<SearchResult>
  - Use Gemini with Google Search grounding
  - Run searches:
    - "{client.name} {client.town} LinkedIn"
    - "{client.name} reviews"
    - "{client.name} news 2024"
    - "{client.name} {client.town}" (general)
  - Collect all URLs from search results
  - Return raw URL list for curation

### 8.2 Create Search Prompt Template
- [ ] System prompt explaining research goal
- [ ] Include client details (name, town, existing website if known)
- [ ] Include sales pitch for context
- [ ] Request comprehensive URL discovery
- [ ] Instruct to return all potentially relevant URLs found

---

## Phase 9: Analysis Agents

### 9.1 Create People Agent (src/agents/people.ts)
- [ ] Import AI service and types
- [ ] Create analyzePeople(content: string, client: DiscoveredClient): Promise<PeopleResearch>
- [ ] Content = extracted text from LinkedIn profiles, team pages
- [ ] Extract:
  - Decision makers (owners, managers, directors)
  - Their titles and roles
  - LinkedIn URLs
  - Email addresses if found
  - Email patterns if detectable (first.last@company.com)
- [ ] Return structured PeopleResearch

### 9.2 Create People Prompt Template
- [ ] System prompt: "You are extracting contact information for sales outreach"
- [ ] Prioritize: owners > executives > managers > other staff
- [ ] Look for email patterns in the content
- [ ] Output JSON format matching PeopleResearch

### 9.3 Create Company Agent (src/agents/company.ts)
- [ ] Import AI service and types
- [ ] Create analyzeCompany(content: string, client: DiscoveredClient): Promise<CompanyResearch>
- [ ] Content = extracted text from website, LinkedIn company, reviews
- [ ] Extract:
  - Company description
  - Services offered
  - Company size (employees)
  - Year founded
  - Review ratings and highlights
- [ ] Return structured CompanyResearch

### 9.4 Create Company Prompt Template
- [ ] System prompt: "You are analyzing a company for sales outreach"
- [ ] Focus on: what they do, how big they are, their reputation
- [ ] Summarize review sentiment
- [ ] Output JSON format matching CompanyResearch

### 9.5 Create Context Agent (src/agents/context.ts)
- [ ] Import AI service and types
- [ ] Create analyzeContext(content: string, client: DiscoveredClient, salesPitch: string): Promise<ContextResearch>
- [ ] Content = extracted text from news, industry pages
- [ ] Extract:
  - Recent company news
  - Industry trends affecting them
  - Pain points relevant to the sales pitch
  - Opportunities for the pitch
- [ ] Return structured ContextResearch

### 9.6 Create Context Prompt Template
- [ ] System prompt: "You are analyzing business context for targeted sales outreach"
- [ ] Include the sales pitch
- [ ] Find angles that connect the pitch to the company's situation
- [ ] Identify pain points the product/service could solve
- [ ] Output JSON format matching ContextResearch

---

## Phase 10: Email Writer Agent

### 10.1 Create Email Writer Agent (src/agents/email-writer.ts)
- [ ] Import AI service and types
- [ ] Create writeEmail(research: Omit<ClientResearch, 'email'>, salesPitch: string): Promise<EmailDraft>
- [ ] Input: people, company, context research + sales pitch
- [ ] Output: subject, body, warnings

### 10.2 Create Email Prompt Template
- [ ] System prompt: "You are writing a personalized cold outreach email"
- [ ] Rules:
  - NO placeholders like [NAME] or [COMPANY]
  - Use specific details from research
  - If contact name unknown, use smart fallback ("Hi there" or role-based)
  - If critical info missing, add to warnings array
  - Keep email concise (150-250 words)
  - Professional but personable tone
  - Clear call to action
- [ ] Reference specific findings (news, pain points, reviews)
- [ ] Connect to sales pitch naturally

### 10.3 Define Fallback Rules
- [ ] Contact name missing → "Hi there" or "Hello [Title] Team" + warning
- [ ] Company details sparse → Use available info, warn about generic email
- [ ] No pain points found → Use industry-general angles + warning
- [ ] Add warning for each fallback used

---

## Phase 11: Checkpointing System

### 11.1 Create Checkpoint Service (src/output/checkpoints.ts)
- [ ] Define checkpoint file paths:
  - {outputDir}/run-state.json
  - {outputDir}/clients.json
  - {outputDir}/research/{clientId}/research.json
- [ ] Create saveRunState(outputDir, state: RunState): Promise<void>
- [ ] Create loadRunState(outputDir): Promise<RunState | null>
- [ ] Create saveClients(outputDir, clients: DiscoveredClient[]): Promise<void>
- [ ] Create loadClients(outputDir): Promise<DiscoveredClient[] | null>
- [ ] Create saveClientResearch(outputDir, research: ClientResearch): Promise<void>
- [ ] Create loadClientResearch(outputDir, clientId): Promise<ClientResearch | null>
- [ ] Create getCompletedClientIds(outputDir): Promise<string[]>

### 11.2 Create Checkpoint Utilities
- [ ] Create isRunResumable(outputDir): Promise<boolean>
- [ ] Create clearCheckpoints(outputDir): Promise<void>
- [ ] Create getRunProgress(outputDir): Promise<{ total: number, completed: number }>

---

## Phase 12: Report Generation

### 12.1 Create Report Service (src/output/reports.ts)
- [ ] Create generateFinalJson(results: ClientResearch[]): object
  - Include summary stats
  - Include all client research
  - Include metadata (run date, input params)
- [ ] Create generateFinalMarkdown(results: ClientResearch[], input: SalesAgentInput): string
  - Header with run info
  - Summary statistics
  - Per-client sections with:
    - Contacts table
    - Company overview
    - Context & pain points
    - Sources list
    - Email draft
    - Warnings

### 12.2 Create Individual Client Report (Markdown)
- [ ] Create generateClientMarkdown(research: ClientResearch): string
- [ ] Format contacts as markdown table
- [ ] Format sources as bullet list
- [ ] Format email with subject and body
- [ ] Highlight warnings

### 12.3 Create Report Writer
- [ ] Create writeReports(outputDir, results: ClientResearch[], input: SalesAgentInput): Promise<void>
- [ ] Write final-report.json
- [ ] Write final-report.md
- [ ] Write individual research/{clientId}/research.md files

---

## Phase 13: Research Pipeline

### 13.1 Create Per-Client Pipeline (src/orchestrator/research-pipeline.ts)
- [ ] Create researchClient(client: DiscoveredClient, salesPitch: string): Promise<ClientResearch>
- [ ] Step 1: Main Search Agent - get URLs
- [ ] Step 2: URL Curator Agent - filter and categorize
- [ ] Step 3: Tavily Batch Extract - fetch content
- [ ] Step 4: Run 3 Analysis Agents in parallel (Promise.all)
  - People Agent
  - Company Agent
  - Context Agent
- [ ] Step 5: Email Writer Agent - generate email
- [ ] Step 6: Compile results with all source URLs
- [ ] Return ClientResearch

### 13.2 Add Progress Callbacks
- [ ] Define ProgressCallback type
- [ ] Call progress at each step:
  - 'searching' - main search started
  - 'curating' - URL curation started
  - 'extracting' - Tavily extract started
  - 'analyzing' - analysis agents started
  - 'writing-email' - email generation started
  - 'complete' - client research done
- [ ] Pass client ID and step to callback

### 13.3 Add Error Handling
- [ ] Wrap each step in try-catch
- [ ] On search failure: return minimal research with error
- [ ] On extract failure: continue with available content
- [ ] On analysis failure: return partial data with warnings
- [ ] On email failure: return template with warnings
- [ ] Always return a ClientResearch object (never throw)

---

## Phase 14: Main Orchestrator

### 14.1 Create Runner (src/orchestrator/runner.ts)
- [ ] Create runSalesAgent(input: SalesAgentInput): Promise<void>
- [ ] Step 1: Validate config (API keys)
- [ ] Step 2: Setup output directory
- [ ] Step 3: Check for existing run (resume logic)
- [ ] Step 4: Phase 1 - Discovery
  - Load towns for state
  - Run discovery agent
  - Save clients.json checkpoint
- [ ] Step 5: Phase 2 - Research
  - Use p-limit for concurrency
  - Process clients in parallel (default 5)
  - Save checkpoint after each client
  - Skip already-completed clients (resume)
- [ ] Step 6: Phase 3 - Compilation
  - Load all client research
  - Generate final reports
  - Save reports

### 14.2 Add CLI Progress Display
- [ ] Use ora for spinners
- [ ] Use chalk for colored output
- [ ] Display current phase
- [ ] Display client progress: "Researching 45/2341: Joe's Auto Sales"
- [ ] Display per-client step progress
- [ ] Show summary on completion

### 14.3 Add Resume Logic
- [ ] Check if outputDir exists and has run-state.json
- [ ] If --fresh flag: clear checkpoints
- [ ] If resuming: load state, skip completed clients
- [ ] Update run-state.json as clients complete

---

## Phase 15: CLI Entry Point

### 15.1 Create CLI (src/index.ts)
- [ ] Import commander
- [ ] Define program name, description, version
- [ ] Add required options:
  - --state <state>
  - --market <market>
  - --pitch <pitch>
- [ ] Add optional options:
  - --concurrency <number> (default: 5)
  - --output <path> (default: ./output/{run-id})
  - --fresh (boolean flag)
  - --resume <path>
- [ ] Parse arguments
- [ ] Call runSalesAgent with parsed input
- [ ] Handle errors with nice formatting

### 15.2 Add Validation
- [ ] Validate state is a real US state
- [ ] Validate concurrency is 1-20
- [ ] Validate pitch is not empty
- [ ] Validate resume path exists if provided
- [ ] Show helpful error messages

### 15.3 Add Help Text
- [ ] Add examples in help text
- [ ] Document each option
- [ ] Show usage patterns

---

## Phase 16: Package Scripts

### 16.1 Update package.json Scripts
- [ ] Add "start": "bun run src/index.ts"
- [ ] Add "build": "tsc"
- [ ] Add "typecheck": "tsc --noEmit"

### 16.2 Test CLI
- [ ] Run `bun run start --help` - verify help displays
- [ ] Run with missing required args - verify error messages
- [ ] Run with invalid state - verify validation error

---

## Phase 17: Integration Testing

### 17.1 Test Discovery Phase
- [ ] Run discovery for one small state (e.g., Delaware)
- [ ] Verify clients.json is created
- [ ] Verify client data structure is correct
- [ ] Verify deduplication works

### 17.2 Test Research Pipeline
- [ ] Run full pipeline for 1 client
- [ ] Verify all agents execute
- [ ] Verify research.json structure
- [ ] Verify sources are collected
- [ ] Verify email is generated

### 17.3 Test Checkpointing
- [ ] Start a run, interrupt it
- [ ] Resume the run
- [ ] Verify completed clients are skipped
- [ ] Verify final report includes all clients

### 17.4 Test Error Handling
- [ ] Test with invalid API key
- [ ] Test with unreachable URL
- [ ] Verify graceful degradation
- [ ] Verify warnings in output

---

## Phase 18: Documentation

### 18.1 Create README.md
- [ ] Project description
- [ ] Features list
- [ ] Installation instructions
- [ ] Configuration (env vars)
- [ ] Usage examples
- [ ] Output format documentation

### 18.2 Update .env.example
- [ ] Add comments explaining each variable
- [ ] Add links to get API keys

---

## Execution Order Summary

For sequential sub-agent execution, process phases in order:

1. **Phase 1** (1.1 → 1.5): Project setup
2. **Phase 2** (2.1 → 2.5): Type definitions
3. **Phase 3** (3.1 → 3.2): Config & utilities
4. **Phase 4** (4.1 → 4.2): Static data
5. **Phase 5** (5.1 → 5.2): Services layer
6. **Phase 6** (6.1 → 6.3): Discovery agent
7. **Phase 7** (7.1 → 7.3): URL curator agent
8. **Phase 8** (8.1 → 8.2): Search agent
9. **Phase 9** (9.1 → 9.6): Analysis agents
10. **Phase 10** (10.1 → 10.3): Email writer agent
11. **Phase 11** (11.1 → 11.2): Checkpointing
12. **Phase 12** (12.1 → 12.3): Report generation
13. **Phase 13** (13.1 → 13.3): Research pipeline
14. **Phase 14** (14.1 → 14.3): Main orchestrator
15. **Phase 15** (15.1 → 15.3): CLI entry point
16. **Phase 16** (16.1 → 16.2): Package scripts
17. **Phase 17** (17.1 → 17.4): Integration testing
18. **Phase 18** (18.1 → 18.2): Documentation

Each sub-phase (e.g., 6.1, 6.2, 6.3) is a discrete task suitable for a single sub-agent.

# AI Sales Agent - Design Document

**Date:** 2024-12-06
**Status:** Approved

## Overview

An automated sales research agent that:
1. Discovers potential clients in a specific market/industry within a US state
2. Deeply researches each client using parallel AI agents
3. Generates personalized outreach emails with minimal placeholders

## User Input

```typescript
interface SalesAgentInput {
  state: string;              // e.g., "Texas"
  market: string;             // e.g., "car dealerships"
  salesPitch: string;         // what you're selling, context, angles
  concurrency?: number;       // clients in parallel (default: 5)
}
```

## Architecture

### High-Level Flow

```
User Input → State, Market, Sales Pitch

PHASE 1: DISCOVERY
├── Load towns from us-towns.json for state
├── For each town (batched):
│   └── Gemini + Google Search: "{market} in {town}, {state}"
├── URL Curator Agent: dedupe, filter junk, normalize
└── Save: clients.json (all discovered businesses)

PHASE 2: RESEARCH (5 clients parallel)
│
├── Per Client:
│   ├── Main Search Agent (Gemini + Google Search)
│   │   └── Searches: "{client name} LinkedIn", "{client} reviews", "{client} news"
│   │   └── Returns: list of URLs found
│   │
│   ├── URL Curator Agent
│   │   └── Input: raw URLs from search
│   │   └── Output: curated URLs by category (linkedin, website, news, reviews)
│   │   └── Decides: which URLs are worth extracting
│   │
│   ├── Tavily Batch Extract
│   │   └── Single API call with all curated URLs
│   │   └── Returns: extracted content per URL
│   │
│   ├── Analysis Agents (parallel, Gemini)
│   │   ├── People Agent → contacts, decision makers
│   │   ├── Company Agent → services, size, reputation
│   │   └── Context Agent → news, trends, pain points
│   │
│   ├── Email Writer Agent (Gemini)
│   │   └── Input: all 3 analysis reports + sales pitch
│   │   └── Output: personalized email + warnings
│   │
│   └── Checkpoint: save research.json + research.md

PHASE 3: COMPILATION
├── Aggregate all client research
├── Generate final-report.json (structured)
├── Generate final-report.md (human-readable)
└── Include all source URLs per client
```

## Technology Stack

| Component | Choice |
|-----------|--------|
| Search | Gemini + Google Search grounding |
| Extraction | Tavily Extract API (batched) |
| AI Provider | Gemini for all agents |
| Concurrency | 5 clients parallel, 3 analysis agents per client |
| Checkpointing | File-based (JSON) |
| Output | JSON + Markdown |
| Runtime | Bun |
| UI (later) | Next.js + Shadcn + Tailwind |

### Dependencies

```json
{
  "dependencies": {
    "ai": "^3.x",
    "@ai-sdk/google": "^0.x",
    "p-limit": "^5.x",
    "slugify": "^1.x",
    "zod": "^3.x",
    "commander": "^12.x",
    "ora": "^8.x",
    "chalk": "^5.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/node": "^20.x"
  }
}
```

## Data Structures

```typescript
// Phase 1 Output: Client Discovery
interface DiscoveredClient {
  id: string;                 // slug: "joes-auto-dallas"
  name: string;               // "Joe's Auto Sales"
  town: string;
  state: string;
  address?: string;
  phone?: string;
  website?: string;
  sourceUrl: string;          // where we found them
}

// Phase 2 Output: Research Results
interface ClientResearch {
  client: DiscoveredClient;
  sources: string[];          // ALL URLs used in research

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
    reviews?: { rating: number; count: number; highlights: string[] };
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
    warnings: string[];       // fallbacks used, missing info
  };
}
```

## Agent Specifications

### 1. Discovery Agent
- **Input:** Town list, market, state
- **Tool:** Gemini + Google Search grounding
- **Query pattern:** `"{market} in {town}, {state}"`
- **Output:** Raw list of businesses with URLs

### 2. URL Curator Agent
- **Input:** Raw URLs from any search
- **Job:**
  - Filter out junk (ads, aggregator sites, irrelevant pages)
  - Deduplicate (same business, different URLs)
  - Categorize (linkedin-person, linkedin-company, website, news, reviews)
  - Rank by value (official site > directory listing)
- **Output:** Curated URL list with categories

### 3. Main Search Agent
- **Input:** Client name, website, sales pitch context
- **Tool:** Gemini + Google Search grounding
- **Queries:**
  - `"{client name} {town} LinkedIn"`
  - `"{client name} reviews"`
  - `"{client name} news {current year}"`
- **Output:** Raw URLs for curation

### 4. People Agent
- **Input:** Extracted content from LinkedIn/team pages
- **Output:** Contacts list (name, title, LinkedIn URL, email if found)

### 5. Company Agent
- **Input:** Extracted content from website, reviews, LinkedIn company
- **Output:** Company profile (description, services, size, ratings)

### 6. Context Agent
- **Input:** Extracted content from news, industry pages + sales pitch
- **Output:** Pain points, recent news, angles for the pitch

### 7. Email Writer Agent
- **Input:** People + Company + Context reports, sales pitch
- **Output:** Subject, body, warnings for fallbacks used
- **Rules:**
  - Critical fields (company name, pitch) must be present
  - Non-critical (contact name) use smart fallbacks with warnings
  - No placeholders like `[INSERT NAME]` - use fallbacks or warn

## Project Structure

```
ai-sales-agent/
├── package.json
├── tsconfig.json
├── .env.example
├── .env
│
├── data/
│   └── us-towns.json
│
├── output/                      # Generated at runtime
│   └── {run-id}/
│       ├── clients.json
│       ├── research/
│       │   └── {client-slug}/
│       │       ├── research.json
│       │       └── research.md
│       ├── final-report.json
│       └── final-report.md
│
├── src/
│   ├── index.ts
│   ├── config.ts
│   │
│   ├── types/
│   │   └── index.ts
│   │
│   ├── data/
│   │   └── towns.ts
│   │
│   ├── services/
│   │   ├── tavily.ts
│   │   └── ai.ts
│   │
│   ├── agents/
│   │   ├── discovery.ts
│   │   ├── url-curator.ts
│   │   ├── search.ts
│   │   ├── people.ts
│   │   ├── company.ts
│   │   ├── context.ts
│   │   └── email-writer.ts
│   │
│   ├── orchestrator/
│   │   ├── research-pipeline.ts
│   │   └── runner.ts
│   │
│   └── output/
│       ├── checkpoints.ts
│       └── reports.ts
│
└── app/                         # Next.js UI (later)
    └── ...
```

## CLI Interface

```bash
# Basic usage
bun run start --state "Texas" --market "car dealerships" --pitch "We offer AI-powered CRM solutions..."

# With options
bun run start \
  --state "California" \
  --market "HVAC contractors" \
  --pitch "Our scheduling software reduces missed appointments by 60%" \
  --concurrency 3 \
  --output ./my-output \
  --fresh

# Resume interrupted run
bun run start --resume ./output/2024-12-06-texas-dealerships
```

### CLI Options

| Flag | Description | Default |
|------|-------------|---------|
| `--state` | US state to search | required |
| `--market` | Industry/business type | required |
| `--pitch` | Sales pitch context | required |
| `--concurrency` | Parallel clients | 5 |
| `--output` | Output directory | ./output/{run-id} |
| `--fresh` | Ignore checkpoints | false |
| `--resume` | Resume from directory | - |

## Error Handling

### Rate Limiting
- Gemini: Built-in retry with exponential backoff
- Tavily Extract: Batch up to 20 URLs per call, queue if more
- Configurable delay between client batches

### Search Returns No Results
- Town has no businesses → Skip, log to report
- Client has no researchable URLs → Mark as "minimal data", still attempt email

### Extraction Failures
- URL returns 404/blocked → Log as "unavailable", continue with others
- Tavily times out → Retry once, then skip URL

### Agent Failures
- Analysis agent errors → Return partial data with warning
- Email agent can't write → Return template with clear warnings

### Checkpointing
- Save after each client completes
- On restart: detect existing checkpoints, skip completed
- `--fresh` flag to ignore checkpoints

## Output Format

### final-report.md (excerpt)

```markdown
# Sales Research Report
**State:** Texas | **Market:** Car Dealerships | **Date:** 2024-12-06

## Summary
- **Total clients discovered:** 2,341
- **Clients researched:** 2,341
- **Emails generated:** 2,298
- **Emails with warnings:** 143

---

## Joe's Auto Sales - Dallas

### Contacts
| Name | Title | LinkedIn | Email |
|------|-------|----------|-------|
| Joe Martinez | Owner | linkedin.com/in/joe-martinez | joe@joesauto.com |

### Company Overview
Family-owned dealership since 1987. 47 employees. 4.2★ (892 reviews).

### Context & Pain Points
- Recently expanded to second location (Feb 2024)
- Reviews mention slow follow-up on online inquiries

### Sources
- https://joesautosales.com/about
- https://linkedin.com/company/joes-auto-sales
- https://linkedin.com/in/joe-martinez

### Email Draft
**Subject:** Helping Joe's Auto improve lead response times

**Body:**
Hi Joe,

Congratulations on the new location...

**Warnings:** None
```

## Future Enhancements

### LinkedIn API Integration
- Add `src/services/linkedin.ts`
- OAuth2 flow for authentication
- Replace LinkedIn URL extraction with direct API calls
- Get verified emails, connection counts, recent posts

### UI Layer (Next.js + Shadcn)
- Dashboard to configure and launch runs
- Real-time progress tracking
- Browse/filter results
- Edit emails before export
- Export to CSV/CRM formats

### Additional
- Email verification API (ZeroBounce, Hunter.io)
- CRM export (HubSpot, Salesforce)
- Auto-send via SendGrid/Resend
- Multi-state runs

import { z } from "zod";
import { generateObjectWithRetry } from "../services/ai.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import type {
  DiscoveredClient,
  PeopleResearch,
  CompanyResearch,
  ContextResearch,
} from "../types/index.ts";

/**
 * Combined analysis agent that extracts people, company, and context information
 * in a single LLM call to reduce token usage.
 */

const combinedAnalysisSchema = z.object({
  people: z.object({
    contacts: z.array(
      z.object({
        name: z.string().describe("Full name of the contact"),
        title: z.string().describe("Job title or role"),
        linkedIn: z.string().optional().describe("LinkedIn profile URL if found"),
        email: z.string().optional().describe("Email address if found or deduced"),
      })
    ),
    rawFindings: z.string().describe("Summary of all people-related findings"),
  }),
  company: z.object({
    description: z.string().describe("Brief description of what the company does"),
    services: z.array(z.string()).describe("List of services or products offered"),
    size: z.string().optional().describe("Company size (employees, locations, etc.)"),
    founded: z.string().optional().describe("Year founded or how long in business"),
    reviews: z
      .object({
        rating: z.number().describe("Average rating (1-5 scale)"),
        count: z.number().describe("Number of reviews"),
        highlights: z.array(z.string()).describe("Key themes from reviews"),
      })
      .optional()
      .describe("Review information if available"),
    rawFindings: z.string().describe("Summary of all company-related findings"),
  }),
  context: z.object({
    recentNews: z
      .array(z.string())
      .describe("Recent news or events about the company"),
    industryTrends: z
      .array(z.string())
      .describe("Industry trends affecting this business"),
    painPoints: z
      .array(z.string())
      .describe("Potential pain points relevant to the sales pitch"),
    rawFindings: z.string().describe("Summary of contextual findings"),
  }),
});

const COMBINED_ANALYSIS_SYSTEM_PROMPT = `You are a comprehensive B2B sales research analyst. Your task is to analyze content and extract three categories of information in one pass.

## CATEGORY 1: PEOPLE (Contacts & Decision-Makers)

PRIORITIZE finding:
1. Owners and founders
2. C-level executives (CEO, CFO, COO, etc.)
3. General managers and directors
4. Sales managers and purchasing managers
5. Other relevant staff

For each person, extract:
- Full name
- Job title/role
- LinkedIn URL (if available)
- Email address (if found or can be deduced from patterns like first.last@company.com)

## CATEGORY 2: COMPANY (Business Intelligence)

EXTRACT:
1. Company description - what they do, their focus areas
2. Services/products - specific offerings
3. Company size - number of employees, locations, fleet size, etc.
4. History - when founded, how long in business
5. Reviews - ratings, review counts, common themes (positive and negative)
6. Unique selling points - what makes them different

## CATEGORY 3: CONTEXT (Sales Intelligence)

FIND:
1. Recent news about the company (expansions, awards, challenges, changes)
2. Industry trends that might affect them
3. Pain points that the sales pitch could address
4. Opportunities for connection or personalization

Be factual and only include information actually found in the content. Think like a salesperson trying to find the perfect opening for a conversation.`;

export interface CombinedAnalysisResult {
  people: PeopleResearch;
  company: CompanyResearch;
  context: ContextResearch;
}

export async function analyzeClient(
  content: string,
  client: DiscoveredClient,
  salesPitch: string
): Promise<CombinedAnalysisResult> {
  // Return defaults if no content
  if (!content || content.trim().length === 0) {
    return {
      people: {
        contacts: [],
        rawFindings: "No content available to analyze for people information.",
      },
      company: {
        description: `${client.name} is a business located in ${client.town}, ${client.state}.`,
        services: [],
        rawFindings: "No content available to analyze for company information.",
      },
      context: {
        recentNews: [],
        industryTrends: [],
        painPoints: [],
        rawFindings: "No content available to analyze for contextual information.",
      },
    };
  }

  const result = await generateObjectWithRetry({
    system: COMBINED_ANALYSIS_SYSTEM_PROMPT,
    prompt: `Analyze this content to extract comprehensive research for "${client.name}" (${client.town}, ${client.state}).

KNOWN INFORMATION:
- Website: ${client.website ?? "Unknown"}
- Address: ${client.address ?? "Unknown"}
- Phone: ${client.phone ?? "Unknown"}

SALES PITCH CONTEXT:
${salesPitch}

CONTENT TO ANALYZE:
${content}

Extract all three categories:

1. PEOPLE - Find contacts and decision-makers with names, titles, LinkedIn URLs, and emails
2. COMPANY - Extract description, services, size, founding date, and reviews
3. CONTEXT - Identify recent news, industry trends, and pain points relevant to the sales pitch

Be thorough but only include information actually found in the content.`,
    schema: combinedAnalysisSchema,
    schemaName: "CombinedAnalysis",
    schemaDescription: "Combined research results covering people, company, and context",
  });

  // Track token usage
  tokenTracker.track({
    model: "gemini-2.5-flash",
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    operation: "analyzer",
    clientId: client.id,
  });

  return {
    people: result.object.people,
    company: result.object.company,
    context: result.object.context,
  };
}

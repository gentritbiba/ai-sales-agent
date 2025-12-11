import { searchForClient } from "../agents/search.ts";
import { curateUrls } from "../agents/url-curator.ts";
import { analyzeClient } from "../agents/analyzer.ts";
import { writeEmail } from "../agents/email-writer.ts";
import { extractUrls } from "../services/tavily.ts";
import { processContent } from "../services/content-processor.ts";
import type {
  DiscoveredClient,
  ClientResearch,
  ProgressCallback,
  PeopleResearch,
  CompanyResearch,
  ContextResearch,
} from "../types/index.ts";

export async function researchClient(
  client: DiscoveredClient,
  salesPitch: string,
  onProgress?: ProgressCallback
): Promise<ClientResearch> {
  const sources: string[] = [];

  // Step 1: Main Search Agent - get URLs
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "searching",
    message: "Searching for company information, LinkedIn profiles, and news...",
  });

  let searchResult;
  try {
    searchResult = await searchForClient(client, salesPitch, onProgress);
    sources.push(...searchResult.urls);
  } catch (error) {
    console.error(`Search failed for ${client.name}:`, error);
    searchResult = { urls: [], queries: [] };
  }

  // Step 2: URL Curator Agent - filter and categorize
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "curating",
    message: `Filtering and categorizing ${searchResult.urls.length} URLs by relevance...`,
    urlsFound: searchResult.urls.length,
  });

  let curationResult;
  try {
    curationResult = await curateUrls(searchResult.urls, {
      clientName: client.name,
      market: "business",
      salesPitch,
      clientId: client.id,
    });
  } catch (error) {
    console.error(`Curation failed for ${client.name}:`, error);
    curationResult = { urls: [], skipped: [] };
  }

  // Step 3: Tavily Batch Extract - fetch content
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "extracting",
    message: `Extracting content from ${curationResult.urls.length} curated sources...`,
    urlsFound: searchResult.urls.length,
    urlsCurated: curationResult.urls.length,
  });

  const urlsToExtract = curationResult.urls.map((u) => u.url);
  let extractedContent: Record<string, string> = {};

  if (urlsToExtract.length > 0) {
    try {
      const extractResults = await extractUrls(urlsToExtract);
      for (const result of extractResults) {
        if (!result.error && result.content) {
          // Process content: remove noise and truncate to 15k chars
          extractedContent[result.url] = processContent(result.content);
          sources.push(result.url);
        }
      }
    } catch (error) {
      console.error(`Extraction failed for ${client.name}:`, error);
    }
  }

  // Combine all extracted content for the unified analysis agent
  const allContent = Object.values(extractedContent).join("\n\n---\n\n");
  const extractedCount = Object.keys(extractedContent).length;

  // Step 4: Combined Analysis Agent - extract people, company, and context in one call
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "analyzing",
    message: `Analyzing ${extractedCount} sources with AI...`,
    urlsFound: searchResult.urls.length,
    urlsCurated: curationResult.urls.length,
    urlsExtracted: extractedCount,
  });

  let peopleResult: PeopleResearch;
  let companyResult: CompanyResearch;
  let contextResult: ContextResearch;

  try {
    const analysisResult = await analyzeClient(allContent, client, salesPitch);
    peopleResult = analysisResult.people;
    companyResult = analysisResult.company;
    contextResult = analysisResult.context;
  } catch (error) {
    console.error(`Analysis failed for ${client.name}:`, error);
    // Fallback defaults
    peopleResult = {
      contacts: [],
      rawFindings: "Analysis failed",
    };
    companyResult = {
      description: `${client.name} is a business in ${client.town}, ${client.state}.`,
      services: [],
      rawFindings: "Analysis failed",
    };
    contextResult = {
      recentNews: [],
      industryTrends: [],
      painPoints: [],
      rawFindings: "Analysis failed",
    };
  }

  // Step 5: Email Writer Agent - generate email
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "writing-email",
    message: "Writing personalized outreach email based on research...",
    urlsFound: searchResult.urls.length,
    urlsCurated: curationResult.urls.length,
    urlsExtracted: extractedCount,
  });

  let emailResult;
  try {
    emailResult = await writeEmail(
      client,
      peopleResult,
      companyResult,
      contextResult,
      salesPitch
    );
  } catch (error) {
    console.error(`Email writing failed for ${client.name}:`, error);
    emailResult = {
      subject: `Introduction - ${client.name}`,
      body: `Hi,\n\nI wanted to reach out regarding ${salesPitch}.\n\nWould you have time for a brief call this week?\n\nBest regards`,
      warnings: ["Email generation failed - using basic template"],
    };
  }

  // Step 6: Compile results
  onProgress?.({
    clientId: client.id,
    clientName: client.name,
    town: client.town,
    step: "complete",
    message: `Research complete - found ${peopleResult.contacts.length} contacts, ${companyResult.services.length} services`,
    urlsFound: searchResult.urls.length,
    urlsCurated: curationResult.urls.length,
    urlsExtracted: extractedCount,
  });

  return {
    client,
    sources: [...new Set(sources)],
    people: peopleResult,
    company: companyResult,
    context: contextResult,
    email: emailResult,
  };
}

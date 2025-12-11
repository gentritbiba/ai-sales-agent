import { z } from "zod";
import { generateObjectWithRetry, geminiFlash, gemini3Pro } from "../services/ai.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import type {
  DiscoveredClient,
  PeopleResearch,
  CompanyResearch,
  ContextResearch,
  EmailDraft,
} from "../types/index.ts";

// Token threshold for using the premium model
// If input is <= 3000 tokens (~12000 chars), use gemini-3-pro for better quality
const PREMIUM_MODEL_CHAR_THRESHOLD = 12000;

const emailDraftSchema = z.object({
  subject: z.string().describe("Email subject line"),
  body: z.string().describe("Email body"),
  warnings: z
    .array(z.string())
    .describe("Warnings about fallbacks or missing information used"),
});

const EMAIL_SYSTEM_PROMPT = `You are an expert B2B cold email copywriter. Write personalized, compelling outreach emails.

CRITICAL RULES:
1. NO PLACEHOLDERS - Never use [NAME], [COMPANY], {{variable}}, or similar placeholders
2. Use real information from the research or use smart fallbacks
3. Keep emails concise (150-250 words)
4. Professional but personable tone
5. Clear call to action
6. Reference specific findings from research when possible

FALLBACK RULES (add to warnings when used):
- No contact name found → Use "Hi there" or "Hello" (add warning: "No contact name - used generic greeting")
- No specific pain point → Use industry-general angle (add warning: "No specific pain points - used industry angle")
- Limited company info → Keep it brief and focus on value prop (add warning: "Limited company details available")

EMAIL STRUCTURE:
1. Opening - Personal connection or relevant observation
2. Value proposition - What you're offering and why it matters to them
3. Proof point - Brief evidence or credibility builder
4. Call to action - Clear next step
5. Sign off - Professional closing

Make the email feel like it was written specifically for this recipient.`;

export async function writeEmail(
  client: DiscoveredClient,
  people: PeopleResearch,
  company: CompanyResearch,
  context: ContextResearch,
  salesPitch: string
): Promise<EmailDraft> {
  const primaryContact = people.contacts[0];
  const hasContactName = primaryContact?.name && primaryContact.name.length > 0;
  const hasPainPoints = context.painPoints.length > 0;
  const hasRecentNews = context.recentNews.length > 0;
  const hasReviews = company.reviews !== undefined;

  const researchSummary = `
COMPANY: ${client.name}
LOCATION: ${client.town}, ${client.state}
${client.website ? `WEBSITE: ${client.website}` : ""}

CONTACT INFORMATION:
${hasContactName ? `Primary Contact: ${primaryContact.name} (${primaryContact.title})` : "No specific contact found"}
${primaryContact?.email ? `Email: ${primaryContact.email}` : ""}

COMPANY DETAILS:
${company.description}
Services: ${company.services.join(", ") || "Not specified"}
${company.size ? `Size: ${company.size}` : ""}
${company.founded ? `Founded: ${company.founded}` : ""}
${hasReviews && company.reviews ? `Reviews: ${company.reviews.rating}/5 (${company.reviews.count} reviews)` : ""}

CONTEXT:
${hasRecentNews ? `Recent News: ${context.recentNews.join("; ")}` : "No recent news found"}
${hasPainPoints ? `Pain Points: ${context.painPoints.join("; ")}` : "No specific pain points identified"}
Industry Trends: ${context.industryTrends.join("; ") || "None identified"}
`;

  const userPrompt = `Write a personalized cold outreach email for this prospect.

SALES PITCH:
${salesPitch}

RESEARCH FINDINGS:
${researchSummary}

INSTRUCTIONS:
1. Write a compelling subject line
2. Write the email body (150-250 words)
3. Use specific details from the research to personalize
4. NO PLACEHOLDERS - use real info or smart fallbacks
5. Add warnings for any fallbacks used

${!hasContactName ? "NOTE: No contact name was found - use an appropriate fallback greeting and add a warning." : ""}
${!hasPainPoints ? "NOTE: No specific pain points found - use industry-general angles and add a warning." : ""}
`;

  // Select model based on input size
  // Use premium model (gemini-3-pro) for reasonable input sizes for better email quality
  const totalInputChars = EMAIL_SYSTEM_PROMPT.length + userPrompt.length;
  const usePremium = totalInputChars <= PREMIUM_MODEL_CHAR_THRESHOLD;
  const selectedModel = usePremium ? gemini3Pro : geminiFlash;
  const modelName = usePremium ? "gemini-3-pro-preview" : "gemini-2.5-flash";

  const result = await generateObjectWithRetry({
    model: selectedModel,
    system: EMAIL_SYSTEM_PROMPT,
    prompt: userPrompt,
    schema: emailDraftSchema,
    schemaName: "EmailDraft",
    schemaDescription: "Personalized cold outreach email",
  });

  // Track token usage
  tokenTracker.track({
    model: modelName,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    operation: "email-writer",
    clientId: client.id,
  });

  const additionalWarnings: string[] = [];
  if (!hasContactName && !result.object.warnings.some((w) => w.toLowerCase().includes("contact"))) {
    additionalWarnings.push("No contact name found - used generic greeting");
  }
  if (!hasPainPoints && !result.object.warnings.some((w) => w.toLowerCase().includes("pain"))) {
    additionalWarnings.push("No specific pain points identified - used general industry angle");
  }

  return {
    ...result.object,
    warnings: [...result.object.warnings, ...additionalWarnings],
  };
}

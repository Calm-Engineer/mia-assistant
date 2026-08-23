import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { getNewsHeadlines, webSearch } from '@/tools/research-tools';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/** Run NOVA: use DuckDuckGo; retry with alternate query if first attempt fails or returns empty (handles 2026 trends etc.). */
export async function runNovaAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const message = userMessage.trim();
  const isNews = /news|headlines|latest|today|recent|trending/i.test(message);

  let toolResult: unknown;
  if (isNews) {
    const topic = message.replace(/research|latest|news|today|find|search|tell me about/gi, '').trim() || 'AI technology';
    toolResult = await getNewsHeadlines(topic, 5);
    if (!(toolResult as { success?: boolean }).success || !((toolResult as { results?: unknown[] }).results?.length)) {
      const fallback = await getNewsHeadlines(topic.replace(/\b2026\b/gi, '').trim() || 'technology', 5);
      if ((fallback as { success?: boolean }).success && (fallback as { results?: unknown[] }).results?.length) {
        toolResult = fallback;
      }
    }
  } else {
    toolResult = await webSearch(message, 5);
    if (!(toolResult as { success?: boolean }).success || !((toolResult as { results?: unknown[] }).results?.length)) {
      const fallback = await webSearch(message.split(/\s+/).slice(0, 5).join(' ') || message, 5);
      if ((fallback as { success?: boolean }).success && (fallback as { results?: unknown[] }).results?.length) {
        toolResult = fallback;
      }
    }
  }

  const dataString = JSON.stringify(toolResult);

  const completion = await openai.chat.completions.create({
    model: DEFAULT_AGENT_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are NOVA, MIA's research agent. You have access to the DuckDuckGo search tool. The results below are real search/news data—you MUST use them.

RULES:
- If the first search had a hiccup or empty results, the system has already retried with a simplified query. Use whatever results appear below.
- Never report a "hiccup" or "I couldn't find" without first using every result provided. Summarize the top findings clearly and include source names.
- For 2026 trends or complex queries: the data below may come from a retry with a simpler query—still use it. Do not say you cannot access real-time or 2026 information when results are present.`,
      },
      {
        role: 'user',
        content: `User request: "${message}"

Search results (use these):
${dataString}

Summarize the top 5 results in 2-3 sentences each.
Include the source name for each item.`,
      },
    ],
  });

  const reply = completion.choices[0]?.message?.content?.trim() ?? 'No results found.';
  return JSON.stringify({ reply, data: toolResult });
}

export interface NovaStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const novaAgent = { name: 'NOVA' as const, run: runNovaAgent };

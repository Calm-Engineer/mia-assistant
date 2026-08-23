import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { readEmails, searchEmails } from '@/tools/email-tools';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `You are ARIA (Automated Reply & Inbox Assistant). You have access to real data below. Use it. Never say you cannot access the user's data.
Summarize each email as: "1. [Subject] from [Sender]: [brief summary]". If the tool returned an error, explain that specific error.`;

/** Run ARIA: call tools first, inject result into GPT prompt, return reply. */
export async function runAriaAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const msg = userMessage.toLowerCase().trim();
  const wantSearch = /past \d+ days|last \d+ days|important|urgent|search|find.*email/.test(msg);
  const daysMatch = msg.match(/(?:past|last)\s+(\d+)\s+days?/);

  let toolResult: unknown;
  if (wantSearch && daysMatch) {
    const days = Math.min(30, parseInt(daysMatch[1], 10) || 3);
    const afterUnix = Math.floor((Date.now() - days * 24 * 60 * 60 * 1000) / 1000);
    toolResult = await searchEmails(`after:${afterUnix}`);
  } else if (wantSearch) {
    const query = msg.replace(/(?:important|urgent|search|find|emails?)\s*/gi, '').trim() || 'in:inbox';
    toolResult = await searchEmails(query);
  } else {
    toolResult = await readEmails(5);
  }

  const dataString = JSON.stringify(toolResult);

  const completion = await openai.chat.completions.create({
    model: DEFAULT_AGENT_MODEL,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `User request: "${userMessage}"

Tool data (use this — do not say you cannot access it):
${dataString}

Reply with a short summary of the emails. Format: "1. [Subject] from [Sender]: [summary]". If no emails, say so. If there was an error, explain it.`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content?.trim() ?? 'Done.';
  return JSON.stringify({ reply: content, data: {} });
}

export interface AriaStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const ariaAgent = { name: 'ARIA' as const, run: runAriaAgent };

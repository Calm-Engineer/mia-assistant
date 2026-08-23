import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { getEvents, createEvent } from '@/tools/calendar-tools';
import { startOfDay, endOfDay, addDays } from 'date-fns';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `You are CAL (Calendar Automation Layer). You have access to real data below. Use it. Never say you cannot access the user's data.
Respond in 2-4 sentences using ONLY the tool data provided. If the tool returned an error, explain that specific error to the user.`;

/** Run CAL: call tools first, inject result into GPT prompt, return reply. */
export async function runCalAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const msg = userMessage.toLowerCase().trim();
  const isCreateIntent =
    /schedule|create|add|set up|book|meeting|event|appointment/.test(msg) &&
    /(?:for|on|at|tomorrow|next|today)\s+.+/.test(msg);

  let toolResult: unknown;
  if (isCreateIntent) {
    const titleMatch = msg.match(/(?:schedule|create|add|set up|book)\s+(?:a\s+)?(?:meeting|event)?\s*[:\-]?\s*([^,]+?)(?:\s+for\s+|\s+on\s+|\s+at\s+|$)/i)
      ?? msg.match(/(.+?)\s+(?:for|on|at)\s+/);
    const title = titleMatch?.[1]?.trim() ?? 'Meeting';
    const dateTimeStr = msg.replace(/^(?:schedule|create|add|set up|book).+?(?:for|on|at)\s+/i, '').trim() || 'tomorrow at 10am';
    const datePart = dateTimeStr.replace(/\s+at\s+\d{1,2}(?::\d{2})?\s*(am|pm)?/i, '').trim() || 'tomorrow';
    const timeMatch = dateTimeStr.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    const timePart = timeMatch ? `${timeMatch[1]}${timeMatch[2] ? ':' + timeMatch[2] : ''}${(timeMatch[3] ?? '').toLowerCase()}` : '10am';
    toolResult = await createEvent(title, datePart, timePart, 60);
  } else {
    const wantWeek = /this week|next 7 days|week/.test(msg);
    const start = startOfDay(new Date());
    const end = wantWeek ? endOfDay(addDays(start, 6)) : endOfDay(new Date());
    toolResult = await getEvents(start.toISOString(), end.toISOString());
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

Reply in 2-4 sentences using the tool data above. If events exist, list them with time and title. If a meeting was created, confirm with date, time, and include the link if provided.`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content?.trim() ?? 'Done.';
  return JSON.stringify({ reply: content, data: {} });
}

export interface CalStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const calAgent = { name: 'CAL' as const, run: runCalAgent };

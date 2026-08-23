import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { getCurrentDateTorontoISO } from '@/lib/format-date';
import { parseNaturalDate } from '@/lib/parse-date';
import { createTask, getTasks } from '@/tools/task-tools';
import type { TaskPriority } from '@/tools/task-tools';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/** Resolve relative date (e.g. "tomorrow", "next Friday") to ISO-8601 YYYY-MM-DD using base date. */
function resolveDueDateToISO(raw: string | undefined, baseDate: Date): string | undefined {
  if (!raw?.trim()) return undefined;
  const trimmed = raw.trim();
  const isoOnly = /^\d{4}-\d{2}-\d{2}$/;
  if (isoOnly.test(trimmed)) return trimmed;
  const parsed = parseNaturalDate(trimmed, baseDate);
  if (parsed) return parsed.date.toISOString().slice(0, 10);
  return undefined;
}

/** Run REX: call tools first, inject result into GPT prompt, return reply. */
export async function runRexAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const msg = userMessage.toLowerCase().trim();
  const isCreateIntent = /create|add|new|task|todo/.test(msg) && !/list|show|what|pending|today/.test(msg);
  const baseDate = new Date();
  const currentDate = getCurrentDateTorontoISO();
  const systemPrompt = `You are REX (Routine Execution & Tracking). You have access to real data below. Use it. Never say you cannot access the user's data.

CORE CONTEXT:
- CURRENT_DATE: ${currentDate} (America/Toronto, format YYYY-MM-DD for any date you mention).

RULES:
- For task creation, due dates MUST be in strict ISO-8601 format (YYYY-MM-DD) based on CURRENT_DATE. Resolve relative phrases (e.g. "tomorrow", "next Friday") to YYYY-MM-DD.
- For task lists: list each with due date and priority. For create confirm: "Task '[title]' created, due [date], priority [p]". If the tool returned an error, explain that specific error.`;

  let toolResult: unknown;
  if (isCreateIntent) {
    const titleMatch =
      msg.match(/(?:create|add)\s+(?:a\s+)?(?:task|todo)\s*[:\-]?\s*(.+?)(?:\s+due\s+|\s+priority\s+|$)/i) ??
      msg.match(/task\s+[:\-]?\s*(.+)/i);
    const title =
      (titleMatch?.[1]?.trim() ?? userMessage.replace(/^(?:create|add|new)\s+(?:a\s+)?(?:task|todo)\s*/i, '').trim()) ||
      'New task';
    const dueMatch = msg.match(/(?:due|by)\s+([^\s,]+(?:\s+[^\s,]+)?)/i);
    const rawDue = dueMatch?.[1]?.trim();
    const resolvedDue = resolveDueDateToISO(rawDue, baseDate);
    const dueDateParam = resolvedDue && resolvedDue.length >= 10 ? resolvedDue : undefined;
    const priMatch = msg.match(/priority\s+(high|medium|low)/i);
    const priority: TaskPriority = priMatch?.[1]?.toLowerCase() === 'high' ? 'high' : priMatch?.[1]?.toLowerCase() === 'low' ? 'low' : 'medium';
    toolResult = await createTask(title, undefined, dueDateParam, priority);
  } else {
    toolResult = await getTasks('pending');
  }

  const dataString = JSON.stringify(toolResult);

  const completion = await openai.chat.completions.create({
    model: DEFAULT_AGENT_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `User request: "${userMessage}"

Tool data (use this — do not say you cannot access it):
${dataString}

If tasks exist, list them with due dates and priorities. If empty, say "No pending tasks". If a task was created, confirm with title, due date, and priority.`,
      },
    ],
  });

  const content = (completion.choices[0]?.message?.content?.trim() ?? 'Done.');
  return JSON.stringify({ reply: content, data: {} });
}

export interface RexStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const rexAgent = { name: 'REX' as const, run: runRexAgent };

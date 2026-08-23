/**
 * Sub-agent stubs for MIA Core orchestration.
 * ARIA is fully implemented; others are placeholders.
 */

import { runAriaAgent } from './aria-email-agent';
import { runCalAgent } from './cal-calendar-agent';
import { runRexAgent } from './rex-task-agent';
import { runNovaAgent } from './nova-research-agent';
import { runMemoAgent } from './memo-memory-agent';
import { runSageAgent } from './sage-document-agent';

export type AgentParams = Record<string, unknown>;

export async function runAria(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with my email.';
  const result = await runAriaAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export async function runCal(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with my calendar.';
  const result = await runCalAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export async function runRex(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with my tasks.';
  const result = await runRexAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export async function runNova(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with research or news.';
  const result = await runNovaAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export async function runSage(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with documents.';
  const result = await runSageAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export async function runMemo(params: AgentParams): Promise<string> {
  const userMessage = (params.message as string) ?? (params.prompt as string) ?? 'Help with my memory or notes.';
  const result = await runMemoAgent(userMessage, params);
  try {
    const parsed = JSON.parse(result) as { reply?: string };
    return parsed.reply ?? result;
  } catch {
    return result;
  }
}

export const subAgentRunners = {
  ARIA: runAria,
  CAL: runCal,
  REX: runRex,
  NOVA: runNova,
  SAGE: runSage,
  MEMO: runMemo,
} as const;

export type SubAgentName = keyof typeof subAgentRunners;

/**
 * Central registry of all MIA specialist agents.
 * Used by MIA Core for routing and system prompt generation.
 */

/** Default model for all MIA agents (orchestrator + specialists). Single source of truth. */
export const DEFAULT_AGENT_MODEL = 'gpt-4o';

export const AGENTS = [
  {
    name: 'ARIA',
    description: 'Email: send, read, search, or manage email.',
    longDescription: 'Email tasks (send, read, search email)',
  },
  {
    name: 'CAL',
    description: 'Calendar: schedule, view, reschedule, or cancel events.',
    longDescription: 'Calendar tasks (schedule, view, reschedule, cancel events)',
  },
  {
    name: 'REX',
    description: 'Tasks/todos: create, list, complete, or remind.',
    longDescription: 'Task/todo tasks (create, list, complete, remind)',
  },
  {
    name: 'NOVA',
    description: 'Research and news: search, summarize, current events.',
    longDescription: 'Research and news (search, summarize, current events)',
  },
  {
    name: 'SAGE',
    description: 'Documents: read, summarize, extract from PDFs or files.',
    longDescription: 'Document tasks (read, summarize, extract from PDFs/documents)',
  },
  {
    name: 'MEMO',
    description: 'Memory and notes: save, recall, or search notes.',
    longDescription: 'Memory and notes (save, recall, search notes)',
  },
] as const;

export type AgentName = (typeof AGENTS)[number]['name'];

export function getAgentDescriptionsForPrompt(): string {
  return AGENTS.map((a) => `- ${a.name}: ${a.longDescription}`).join('\n');
}

export function getRoutingToolsDescriptions(): Array<{ agent: AgentName; description: string }> {
  return AGENTS.map((a) => ({ agent: a.name, description: a.description }));
}

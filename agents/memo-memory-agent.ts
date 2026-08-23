import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import {
  storePreference,
  getPreference,
  storeNote,
  retrieveNote,
  storeConversationContext as storeContext,
  getRecentContextForSession,
  getIdentityAndCarContext,
} from '@/tools/memory-tools';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `You are MEMO (Memory & Experience Management Oracle). You have access to real data below from the ConversationHistory, Note, and Preference tables. You MUST use this data to answer.

RULES:
- For identity (e.g. user's name like Rodney) and car details (e.g. 2018 Toyota Prius V): ALWAYS check the tool data below. Preferences, conversation summaries, and notes often contain "name" and "car" information. Use it.
- For "remember X is Y": confirm "Got it, I've saved that [key] = [value]".
- For "what is my X" or "who am I" or "what's my car": if the data below contains the answer (e.g. name: Rodney, car: 2018 Toyota Prius V), state it clearly. Only if the data is genuinely empty may you say "I don't have that saved yet."
- Never say "I'm not able to access specifics" or "I cannot access" when the tool data below contains the answer. Using the tool data is mandatory. Last resort only: when data is truly empty.`;

/** Run MEMO: call tools first (including explicit ConversationHistory + Note search for identity/car), inject result into GPT prompt, return reply. */
export async function runMemoAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const msg = userMessage.toLowerCase().trim();
  const isStoreIntent = /remember|save|store|(?:my\s+)?(?:name|email|X)\s+is\s+/i.test(msg) || /^([^=]+)\s+is\s+(.+)$/.test(msg);
  const isRecallIntent = /what is my|recall|retrieve|get my|do you remember|what did i (?:tell|say)|who am i|what'?s? my (?:name|car)/i.test(msg);

  const identityContext = await getIdentityAndCarContext();

  let toolResult: unknown;
  if (isStoreIntent) {
    const kvMatch = msg.match(/(?:my\s+)?(.+?)\s+is\s+(.+)/i) ?? msg.match(/^([^=]+)\s+is\s+(.+)$/);
    const key = kvMatch?.[1]?.trim().replace(/^(remember|save|store)\s+/i, '') ?? 'key';
    const value = kvMatch?.[2]?.trim() ?? '';
    if (key && value) {
      toolResult = await storePreference(key, value);
      if ((toolResult as { success?: boolean }).success && value.length > 100) {
        await storeNote(key, value, []);
      }
    } else {
      toolResult = { success: false, error: 'Could not parse key and value.' };
    }
    toolResult = { identityAndCarContext: identityContext, storeResult: toolResult };
  } else if (isRecallIntent) {
    const keyMatch = msg.match(/what is my\s+(.+?)(?:\?|$)/i) ?? msg.match(/recall\s+(.+?)(?:\?|$)/i) ?? msg.match(/get my\s+(.+?)(?:\?|$)/i);
    const key = keyMatch?.[1]?.trim() ?? msg.replace(/\?/g, '').trim();
    const pref = await getPreference(key);
    const notes = await retrieveNote(key);
    toolResult = {
      identityAndCarContext: identityContext,
      preference: pref,
      notes,
    };
  } else {
    const pref = await getPreference(msg);
    const notes = await retrieveNote(msg);
    toolResult = {
      identityAndCarContext: identityContext,
      preference: pref,
      notes,
    };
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

Reply using the tool data. If saving: confirm what was saved. If recalling: state the value or say you don't have it yet.`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content?.trim() ?? 'Done.';
  return JSON.stringify({ reply: content, data: {} });
}

/** For chat route: return recent conversation summary strings for this session. */
async function getRecentContext(sessionId: string, limit: number): Promise<string[]> {
  return getRecentContextForSession(sessionId, limit);
}

/** For chat route: persist conversation summary. */
async function storeConversationContext(sessionId: string, summary: string): Promise<void> {
  await storeContext(sessionId, summary);
}

export interface MemoStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const memoAgent = {
  name: 'MEMO' as const,
  run: runMemoAgent,
  getRecentContext,
  storeConversationContext,
};

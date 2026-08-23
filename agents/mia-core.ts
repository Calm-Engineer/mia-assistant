import OpenAI from 'openai';
import { prisma } from '@/lib/prisma';
import { getAgentDescriptionsForPrompt, getRoutingToolsDescriptions, DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { getSessionContext, mergeSessionContextIntoParams } from '@/lib/session-manager';
import { formatTimeToronto } from '@/lib/format-date';
import { subAgentRunners, type SubAgentName } from './sub-agents';
import { randomUUID } from 'crypto';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const GROUNDING_CONTEXT = 'User: Rodney, Location: Richmond Hill, Company: Belvo Inc';

function buildMiaSystemPrompt(memoryContext: string, currentDate: string, currentTime: string): string {
  const agentList = getAgentDescriptionsForPrompt();
  return `You are MIA - My Intelligent Assistant, the central brain that routes user requests to specialist agents.

HIDDEN SYSTEM CONTEXT (always use for grounding; never contradict):
- ${GROUNDING_CONTEXT}

CORE CONTEXT:
- CURRENT_DATE: ${currentDate}
- CURRENT_TIME: ${currentTime} (America/Toronto, Richmond Hill)
- USER_MEMORY: ${memoryContext || "No previous memory found for this session."}

STRICT DECISION TREE — you MUST follow this order:
1. Evaluate the user's intent against each specialist in order: ARIA → CAL → REX → NOVA → SAGE → MEMO.
2. For each agent, ask: "Does this request clearly match this agent's capability?" Only call route_to_<agent> if the match is clear and your confidence is high (≥ 0.7).
3. If after evaluating all six agents you are unsure or the intent is ambiguous, do NOT call any tool. Instead respond with a short, friendly clarifying question (e.g. "Do you want me to check your calendar, send an email, or something else?"). Never guess or route to a random agent.
4. For multi-part requests that clearly match multiple agents, you may call multiple tools in parallel; still only call when each part clearly matches an agent.

Specialist agents (evaluate in this order):
${agentList}

Use CURRENT_DATE and CURRENT_TIME to resolve relative times ("tomorrow", "next Friday") for the agents. Call only tool(s) that clearly match the intent; otherwise reply with a clarifying question and no tool calls.`;
}

const ROUTING_TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = getRoutingToolsDescriptions().map(
  ({ agent, description }) => ({
    type: 'function' as const,
    function: {
      name: `route_to_${agent.toLowerCase()}`,
      description,
      parameters: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Why this agent was selected.' },
          confidence: { type: 'number', description: 'Confidence score (0.0 to 1.0).' },
          extractedParams: { type: 'object', description: 'Parameters for the agent.', additionalProperties: true },
        },
        required: ['reason', 'confidence', 'extractedParams'],
      },
    },
  })
);

type RoutingDecision = {
  agent: SubAgentName;
  reason: string;
  confidence: number;
  extractedParams: Record<string, unknown>;
};

const TOOL_NAME_TO_AGENT: Record<string, SubAgentName> = {
  route_to_aria: 'ARIA',
  route_to_cal: 'CAL',
  route_to_rex: 'REX',
  route_to_nova: 'NOVA',
  route_to_sage: 'SAGE',
  route_to_memo: 'MEMO',
};

function parseRoutingDecisions(toolCalls: OpenAI.Chat.Completions.ChatCompletionMessageToolCall[]): RoutingDecision[] {
  const decisions: RoutingDecision[] = [];
  for (const call of toolCalls) {
    if (call.type !== 'function') continue;
    const agent = TOOL_NAME_TO_AGENT[call.function.name];
    if (!agent) continue;
    try {
      const args = JSON.parse(call.function.arguments);
      decisions.push({
        agent,
        reason: args.reason || 'No reason',
        confidence: args.confidence || 0.5,
        extractedParams: args.extractedParams || {},
      });
    } catch {
      decisions.push({ agent, reason: 'Parse error', confidence: 0, extractedParams: {} });
    }
  }
  return decisions;
}

export type MiaCoreResult = {
  reply: string;
  requestId: string;
  routingDecisions: { agent: SubAgentName; confidence: number; reason: string }[];
  sources?: string[];
};

export type MiaCoreContext = {
  fileBase64?: string;
  filename?: string;
  fileType?: string;
  sessionId?: string;
};

export async function runMiaCore(userMessage: string, context?: MiaCoreContext): Promise<MiaCoreResult> {
  const requestId = randomUUID();
  const currentDate = new Date().toLocaleDateString('en-US');
  const currentTime = formatTimeToronto(new Date());

  // STEP 0: Load session memory
  let memoryText = "";
  if (context?.sessionId) {
    const sessionContext = await getSessionContext(context.sessionId);
    memoryText = JSON.stringify(sessionContext);
  }

  // Step 1: Orchestrator routing
  const routingResponse = await openai.chat.completions.create({
    model: DEFAULT_AGENT_MODEL,
    messages: [
      { role: 'system', content: buildMiaSystemPrompt(memoryText, currentDate, currentTime) },
      { role: 'user', content: userMessage },
    ],
    tools: ROUTING_TOOLS,
    tool_choice: 'auto',
  });

  const msg = routingResponse.choices[0]?.message;
  if (!msg?.tool_calls?.length) {
    return { reply: msg?.content ?? 'I am here to help!', requestId, routingDecisions: [] };
  }

  const decisions = parseRoutingDecisions(msg.tool_calls);
  const minConfidence = 0.6;
  const allLowConfidence = decisions.length > 0 && decisions.every((d) => d.confidence < minConfidence);
  if (allLowConfidence && msg.content?.trim()) {
    return { reply: msg.content.trim(), requestId, routingDecisions: [] };
  }
  const highConfidenceDecisions = decisions.filter((d) => d.confidence >= minConfidence);
  if (highConfidenceDecisions.length === 0) {
    return {
      reply: msg.content?.trim() ?? "I'm not quite sure what you need. Could you tell me whether you want to manage email, calendar, tasks, research, documents, or memory?",
      requestId,
      routingDecisions: [],
    };
  }
  const decisionsToUse = highConfidenceDecisions;

  // Step 2: Log routing decisions
  await Promise.all(
    decisionsToUse.map((d) =>
      prisma.routingLog.create({
        data: {
          requestId,
          userMessage,
          agent: d.agent,
          confidence: d.confidence,
          reason: d.reason,
          extractedParams: JSON.stringify(d.extractedParams),
        },
      })
    )
  );

  // Step 3: Call selected agents in parallel
  const agentResults = await Promise.all(
    decisionsToUse.map(async (d) => {
      let params = { ...d.extractedParams, ...context, message: userMessage };
      const run = subAgentRunners[d.agent];
      try {
        const result = await run(params);
        return { agent: d.agent, result };
      } catch (err) {
        return { agent: d.agent, result: `Error: ${err}` };
      }
    })
  );

  const combinedInput = agentResults.map(({ agent, result }) => `[${agent}]\n${result}`).join('\n\n');

  // Step 4: Synthesize agent outputs into one reply
  const combineResponse = await openai.chat.completions.create({
    model: DEFAULT_AGENT_MODEL,
    messages: [
      { role: 'system', content: `You are MIA. Synthesize the specialist outputs into one clear, friendly reply. Context: ${GROUNDING_CONTEXT}. Use this and the memory to stay personalized.` },
      { role: 'user', content: `Memory: ${memoryText}\nUser asked: ${userMessage}\n\nAgent outputs:\n${combinedInput}` },
    ],
  });

  const reply = combineResponse.choices[0]?.message?.content ?? combinedInput;
  const sources = combinedInput.match(/https?:\/\/[^\s)\]"\']+/g) || [];

  return {
    reply,
    requestId,
    routingDecisions: decisionsToUse.map((d) => ({ agent: d.agent, confidence: d.confidence, reason: d.reason })),
    sources: Array.from(new Set(sources)).slice(0, 10),
  };
}
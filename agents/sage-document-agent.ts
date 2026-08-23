import OpenAI from 'openai';
import { DEFAULT_AGENT_MODEL } from '@/lib/agent-registry';
import { uploadDocument, extractText, summarizeDocument } from '@/tools/document-tools';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `You are SAGE (Smart Automated General Extractor). You have access to real data below. Use it. Never say you cannot access the user's data.
Return the document summary to the user in 2-4 sentences. If the tool returned an error, explain that specific error.`;

/** Run SAGE: call tools first (upload + extract/summarize), inject result into GPT prompt, return reply. */
export async function runSageAgent(
  userMessage: string,
  context: Record<string, unknown> = {}
): Promise<string> {
  const fileBase64 = context.fileBase64 as string | undefined;
  const filename = (context.filename as string) ?? 'document';
  const fileType = (context.fileType as string) ?? 'txt';

  let toolResult: unknown;
  if (fileBase64 && filename) {
    const buffer = Buffer.from(fileBase64, 'base64');
    const upload = await uploadDocument(buffer, filename, fileType);
    if (!upload.success || !upload.documentId) {
      toolResult = upload;
    } else {
      const extract = await extractText(upload.documentId);
      const summary = await summarizeDocument(upload.documentId, 'medium');
      toolResult = { upload, extract, summary };
    }
  } else {
    toolResult = { success: false, error: 'No file was uploaded. Please upload a document (PDF, TXT, or DOCX).' };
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

Reply with the document summary for the user. If there was an error, explain it.`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content?.trim() ?? 'Done.';
  return JSON.stringify({ reply: content, data: {} });
}

export interface SageStructuredResponse {
  reply: string;
  data?: Record<string, unknown>;
}
export const sageAgent = { name: 'SAGE' as const, run: runSageAgent };

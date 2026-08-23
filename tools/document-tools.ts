import { prisma } from '@/lib/prisma';
import OpenAI from 'openai';
import mammoth from 'mammoth';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SAGE_CATEGORIES = ['Invoice', 'Contract', 'Report', 'Personal', 'Other'] as const;
export type DocumentCategory = (typeof SAGE_CATEGORIES)[number];

function normalizeType(type: string): 'pdf' | 'txt' | 'docx' {
  const t = type.toLowerCase();
  if (t === 'pdf' || t.endsWith('.pdf')) return 'pdf';
  if (t === 'docx' || t.endsWith('.docx') || t === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  return 'txt';
}

async function extractTextFromBuffer(buffer: Buffer, type: 'pdf' | 'txt' | 'docx'): Promise<string> {
  if (type === 'txt') {
    return buffer.toString('utf-8');
  }
  if (type === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  if (type === 'pdf') {
    const pdfParseMod = await import('pdf-parse');
    const PDFParse = (pdfParseMod as { PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string }> } }).PDFParse;
    if (!PDFParse) throw new Error('pdf-parse: PDFParse not found');
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    return (textResult as { text?: string }).text ?? '';
  }
  throw new Error(`Unsupported type: ${type}`);
}

/** 1. Upload document: accept buffer, extract text, store in Prisma. All required fields have fallbacks. */
export async function uploadDocument(
  file: Buffer,
  filename?: string,
  type?: string
): Promise<{ success: boolean; documentId?: string; readable?: string; error?: string }> {
  try {
    const rawTitle = (filename ?? (file as { name?: string }).name ?? '').toString().trim();
    const rawType = (type ?? (file as { type?: string }).type ?? '').toString().trim();
    const title = rawTitle || 'Uploaded Document';
    const typeInput = rawType || 'document';
    const normalizedType = normalizeType(typeInput) || 'document';
    const size = typeof file?.length === 'number' ? Math.max(0, file.length) : 0;
    const text = await extractTextFromBuffer(file, normalizedType);
    const content = (text ?? '').slice(0, 500_000);
    const doc = await prisma.document.create({
      data: {
        filename: title,
        type: normalizedType,
        size,
        content: content || null,
      },
    });
    const readable = `Uploaded "${title}" (${normalizedType}). Text extracted.`;
    return { success: true, documentId: doc.id, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 2. Extract raw text from stored document (returns already-extracted text). */
export async function extractText(documentId: string): Promise<{ success: boolean; text?: string; readable?: string; error?: string }> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { success: false, error: 'Document not found.' };
    const text = doc.content ?? '';
    return { success: true, text, readable: text.slice(0, 2000) + (text.length > 2000 ? '...' : '') };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 3. Summarize document with GPT-4o (short / medium / long). */
export async function summarizeDocument(
  documentId: string,
  length: 'short' | 'medium' | 'long'
): Promise<{ success: boolean; summary?: string; error?: string }> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { success: false, error: 'Document not found.' };
    const text = (doc.content ?? '').slice(0, 12000);
    const lengthInstruction = length === 'short' ? '2-3 sentences' : length === 'medium' ? 'one short paragraph' : 'several paragraphs covering main points';
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: `Summarize the following document in ${lengthInstruction}. Be accurate and neutral.` },
        { role: 'user', content: text },
      ],
    });
    const summary = res.choices[0]?.message?.content?.trim();
    if (summary) {
      await prisma.document.update({
        where: { id: documentId },
        data: { summary },
      });
    }
    return { success: true, summary: summary ?? '' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 4. Extract specific data points (e.g. date, amount, parties) using GPT-4o. */
export async function extractKeyInfo(
  documentId: string,
  fields: string[]
): Promise<{ success: boolean; data?: Record<string, string>; readable?: string; error?: string }> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { success: false, error: 'Document not found.' };
    const text = (doc.content ?? '').slice(0, 12000);
    const fieldList = fields.join(', ');
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: `Extract the following fields from the document. Return valid JSON only: an object with each field name as key and the extracted value (string) or empty string if not found. Fields: ${fieldList}`,
        },
        { role: 'user', content: text },
      ],
    });
    const content = res.choices[0]?.message?.content?.trim() ?? '{}';
    let data: Record<string, string> = {};
    try {
      const parsed = JSON.parse(content);
      if (typeof parsed === 'object' && parsed !== null) data = parsed;
    } catch {
      data = {};
    }
    const readable = Object.entries(data)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    return { success: true, data, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 5. Tag and categorize document (Invoice, Contract, Report, Personal, Other). Auto-categorize if category is "auto". */
export async function organizeDocument(
  documentId: string,
  category: string
): Promise<{ success: boolean; category?: string; readable?: string; error?: string }> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { success: false, error: 'Document not found.' };
    let finalCategory = category;
    if (category.toLowerCase() === 'auto') {
      const res = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: `Classify the document into exactly one of: Invoice, Contract, Report, Personal, Other. Reply with only that one word.`,
          },
          { role: 'user', content: (doc.content ?? '').slice(0, 4000) },
        ],
      });
      const one = res.choices[0]?.message?.content?.trim() ?? 'Other';
      finalCategory = SAGE_CATEGORIES.includes(one as DocumentCategory) ? one : 'Other';
    } else if (!SAGE_CATEGORIES.includes(finalCategory as DocumentCategory)) {
      finalCategory = 'Other';
    }
    await prisma.document.update({
      where: { id: documentId },
      data: { category: finalCategory },
    });
    return { success: true, category: finalCategory, readable: `Categorized as "${finalCategory}".` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 6. Search across all uploaded documents (keyword on content and filename). */
export async function searchDocuments(query: string): Promise<{
  success: boolean;
  documents?: Array<{ id: string; filename: string; type: string; category: string | null; summary: string | null }>;
  readable?: string;
  error?: string;
}> {
  try {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);
    const list = await prisma.document.findMany({
      orderBy: { uploadedAt: 'desc' },
    });
    const filtered =
      terms.length === 0
        ? list
        : list.filter((d) => {
            const searchable = `${d.filename} ${d.content ?? ''} ${d.summary ?? ''}`.toLowerCase();
            return terms.some((t) => searchable.includes(t));
          });
    const documents = filtered.slice(0, 20).map((d) => ({
      id: d.id,
      filename: d.filename,
      type: d.type,
      category: d.category,
      summary: d.summary,
    }));
    const readable = documents.length
      ? documents.map((d) => `• ${d.filename} (${d.type}${d.category ? `, ${d.category}` : ''}) — ${d.summary ?? 'no summary'}`).join('\n')
      : 'No matching documents.';
    return { success: true, documents, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 7. Compare two documents (GPT-4o summary of differences/similarities). */
export async function compareDocuments(
  docId1: string,
  docId2: string
): Promise<{ success: boolean; comparison?: string; error?: string }> {
  try {
    const [d1, d2] = await Promise.all([
      prisma.document.findUnique({ where: { id: docId1 } }),
      prisma.document.findUnique({ where: { id: docId2 } }),
    ]);
    if (!d1 || !d2) return { success: false, error: 'One or both documents not found.' };
    const text1 = (d1.content ?? '').slice(0, 6000);
    const text2 = (d2.content ?? '').slice(0, 6000);
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'Compare the two documents: main similarities and differences. Be concise and structured (e.g. bullet points).',
        },
        { role: 'user', content: `Doc 1 (${d1.filename}):\n${text1}\n\n---\n\nDoc 2 (${d2.filename}):\n${text2}` },
      ],
    });
    const comparison = res.choices[0]?.message?.content?.trim() ?? '';
    return { success: true, comparison };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 8. Export summary as txt or md. */
export async function exportSummary(
  documentId: string,
  format: 'txt' | 'md'
): Promise<{ success: boolean; content?: string; filename?: string; error?: string }> {
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { success: false, error: 'Document not found.' };
    let summary = doc.summary;
    if (!summary) {
      const res = await summarizeDocument(documentId, 'medium');
      summary = res.summary ?? 'No summary generated.';
    }
    const base = doc.filename.replace(/\.[^.]+$/, '');
    const filename = `${base}-summary.${format}`;
    const content = format === 'md' ? `# ${doc.filename}\n\n${summary}` : summary;
    return { success: true, content, filename };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

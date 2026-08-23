import { prisma } from '@/lib/prisma';
import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function keywordWhere(query: string): { OR: Array<{ content?: { contains: string }; tags?: { contains: string } }> } {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);
  if (terms.length === 0) return { OR: [] };
  const or: Array<{ content?: { contains: string }; tags?: { contains: string } }> = [];
  for (const t of terms) {
    or.push({ content: { contains: t } });
    or.push({ tags: { contains: t } });
  }
  return { OR: or };
}

/** 1. Store a note with title, content, tags (tags stored as JSON array string). */
export async function storeNote(
  title: string,
  content: string,
  tags: string[] = []
): Promise<{ success: boolean; noteId?: string; readable?: string; error?: string }> {
  try {
    const tagsJson = JSON.stringify(Array.isArray(tags) ? tags : []);
    const note = await prisma.note.create({
      data: { title, content, tags: tagsJson },
    });
    const readable = `Saved note "${title}" with ${(tags as string[]).length} tag(s).`;
    return { success: true, noteId: note.id, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 2. Retrieve notes by keyword matching on content and tags. */
export async function retrieveNote(query: string): Promise<{
  success: boolean;
  notes?: Array<{ id: string; title: string; content: string; tags: string[] }>;
  readable?: string;
  error?: string;
}> {
  try {
    const where = keywordWhere(query);
    const list = await prisma.note.findMany({
      where: where.OR.length > 0 ? where : undefined,
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const notes = list.map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      tags: (() => {
        try {
          return JSON.parse(n.tags) as string[];
        } catch {
          return [];
        }
      })(),
    }));
    const readable = notes.length
      ? notes.map((n) => `**${n.title}** (${n.tags.join(', ')})\n${n.content.slice(0, 200)}${n.content.length > 200 ? '...' : ''}`).join('\n\n')
      : 'No matching notes.';
    return { success: true, notes, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 3. Save contact info. */
export async function saveContact(
  name: string,
  email?: string,
  phone?: string,
  company?: string,
  notes?: string
): Promise<{ success: boolean; contactId?: string; readable?: string; error?: string }> {
  try {
    const contact = await prisma.contact.create({
      data: { name, email: email ?? undefined, phone: phone ?? undefined, company: company ?? undefined, notes: notes ?? undefined },
    });
    const readable = `Saved contact "${name}".`;
    return { success: true, contactId: contact.id, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 4. Get contact by name (case-insensitive match). */
export async function getContact(name: string): Promise<{
  success: boolean;
  contact?: { name: string; email: string | null; phone: string | null; company: string | null; notes: string | null };
  readable?: string;
  error?: string;
}> {
  try {
    const list = await prisma.contact.findMany({
      where: { name: { contains: name } },
      take: 5,
    });
    if (list.length === 0) return { success: true, readable: 'No contact found.' };
    const c = list[0];
    const contact = { name: c.name, email: c.email, phone: c.phone, company: c.company, notes: c.notes };
    const readable = `${c.name}${c.email ? ` | ${c.email}` : ''}${c.phone ? ` | ${c.phone}` : ''}${c.company ? ` | ${c.company}` : ''}${c.notes ? ` | ${c.notes}` : ''}`;
    return { success: true, contact, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 5. Store a user preference (upsert by key). */
export async function rememberPreference(key: string, value: string): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    await prisma.preference.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
    return { success: true, readable: `Saved preference "${key}".` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 5b. Alias: store preference (same as rememberPreference). */
export async function storePreference(key: string, value: string): Promise<{ success: boolean; readable?: string; error?: string }> {
  return rememberPreference(key, value);
}

/** 6. Get a preference by key. */
export async function getPreference(key: string): Promise<{ success: boolean; value?: string; readable?: string; error?: string }> {
  try {
    const p = await prisma.preference.findUnique({ where: { key } });
    if (!p) return { success: true, readable: 'No preference set.' };
    return { success: true, value: p.value, readable: p.value };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 7. Store conversation context (summary) for a session. */
export async function storeConversationContext(
  sessionId: string,
  summary: string
): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    await prisma.conversationHistory.create({
      data: { sessionId, summary },
    });
    return { success: true, readable: 'Conversation context saved.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 8. Get recent conversation summaries (all sessions). */
export async function getRecentContext(limit: number): Promise<{
  success: boolean;
  summaries?: Array<{ sessionId: string; summary: string; createdAt: Date }>;
  readable?: string;
  error?: string;
}> {
  try {
    const list = await prisma.conversationHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 50),
    });
    const summaries = list.map((r) => ({ sessionId: r.sessionId, summary: r.summary, createdAt: r.createdAt }));
    const readable = summaries.length
      ? summaries.map((s, i) => `[${i + 1}] ${s.summary} (${s.sessionId})`).join('\n')
      : 'No recent context.';
    return { success: true, summaries, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 8a. Get identity and car (and other key) context from ConversationHistory, Note, and Preference for MEMO recall. */
export async function getIdentityAndCarContext(): Promise<{
  success: boolean;
  preferences?: Record<string, string>;
  conversationSummaries?: string[];
  notesMatchingIdentityOrCar?: Array<{ title: string; content: string }>;
  readable?: string;
  error?: string;
}> {
  try {
    const [namePref, carPref, recentConv, notesName, notesCar] = await Promise.all([
      getPreference('name'),
      getPreference('car'),
      getRecentContext(25),
      retrieveNote('name'),
      retrieveNote('car'),
    ]);
    const preferences: Record<string, string> = {};
    if (namePref.success && namePref.value) preferences['name'] = namePref.value;
    if (carPref.success && carPref.value) preferences['car'] = carPref.value;

    const conversationSummaries = recentConv.success && recentConv.summaries
      ? recentConv.summaries.map((s) => s.summary)
      : [];

    const notesMatchingIdentityOrCar: Array<{ title: string; content: string }> = [];
    if (notesName.success && notesName.notes) notesMatchingIdentityOrCar.push(...notesName.notes.map((n) => ({ title: n.title, content: n.content.slice(0, 500) })));
    if (notesCar.success && notesCar.notes) notesMatchingIdentityOrCar.push(...notesCar.notes.map((n) => ({ title: n.title, content: n.content.slice(0, 500) })));

    const readable = [
      preferences.name ? `User's name: ${preferences.name}` : '',
      preferences.car ? `User's car: ${preferences.car}` : '',
      conversationSummaries.length ? `Recent conversation summaries (${conversationSummaries.length}): ${conversationSummaries.slice(0, 5).join(' | ')}` : '',
      notesMatchingIdentityOrCar.length ? `Notes (name/car): ${notesMatchingIdentityOrCar.map((n) => n.title + ': ' + n.content.slice(0, 80)).join('; ')}` : '',
    ].filter(Boolean).join('\n');

    return {
      success: true,
      preferences: Object.keys(preferences).length ? preferences : undefined,
      conversationSummaries: conversationSummaries.length ? conversationSummaries : undefined,
      notesMatchingIdentityOrCar: notesMatchingIdentityOrCar.length ? notesMatchingIdentityOrCar : undefined,
      readable: readable || 'No identity/car context found.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 8b. Get recent conversation summaries for a session (for chat route). Returns array of summary strings. */
export async function getRecentContextForSession(sessionId: string, limit: number): Promise<string[]> {
  try {
    const list = await prisma.conversationHistory.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 50),
    });
    return list.map((r) => r.summary);
  } catch {
    return [];
  }
}

/** 9. Search across all memory: notes (keyword), contacts (name), preferences (key). */
export async function searchMemory(query: string): Promise<{
  success: boolean;
  notes?: Array<{ id: string; title: string; content: string; tags: string[] }>;
  contacts?: Array<{ name: string; email: string | null; phone: string | null; company: string | null }>;
  preferences?: Array<{ key: string; value: string }>;
  readable?: string;
  error?: string;
}> {
  try {
    const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
    const noteWhere = terms.length > 0 ? keywordWhere(query) : { OR: [] };
    const [notes, contacts, prefs] = await Promise.all([
      prisma.note.findMany({
        where: noteWhere.OR.length > 0 ? noteWhere : undefined,
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      terms.length > 0
        ? prisma.contact.findMany({
            where: { OR: terms.map((t) => ({ name: { contains: t } })) },
            take: 10,
          })
        : [],
      terms.length > 0
        ? prisma.preference.findMany({
            where: { OR: terms.map((t) => ({ key: { contains: t } })) },
            take: 10,
          })
        : [],
    ]);
    const noteList = notes.map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      tags: (() => {
        try {
          return JSON.parse(n.tags) as string[];
        } catch {
          return [];
        }
      })(),
    }));
    const contactList = contacts.map((c) => ({ name: c.name, email: c.email, phone: c.phone, company: c.company }));
    const prefList = prefs.map((p) => ({ key: p.key, value: p.value }));
    const parts: string[] = [];
    if (noteList.length) parts.push('Notes:\n' + noteList.map((n) => `• ${n.title}: ${n.content.slice(0, 100)}...`).join('\n'));
    if (contactList.length) parts.push('Contacts:\n' + contactList.map((c) => `• ${c.name} (${c.email ?? c.phone ?? ''})`).join('\n'));
    if (prefList.length) parts.push('Preferences:\n' + prefList.map((p) => `• ${p.key}=${p.value}`).join('\n'));
    const readable = parts.length ? parts.join('\n\n') : 'No results found.';
    return { success: true, notes: noteList, contacts: contactList, preferences: prefList, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** Auto-summarize and store conversation context (call after each exchange to persist memory). */
export async function summarizeAndStoreConversation(
  sessionId: string,
  userMessage: string,
  reply: string
): Promise<void> {
  try {
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'In one short sentence, summarize what the user asked and what was answered. No preamble.',
        },
        { role: 'user', content: `User: ${userMessage.slice(0, 500)}\nAssistant: ${reply.slice(0, 500)}` },
      ],
    });
    const summary = res.choices[0]?.message?.content?.trim() ?? `${userMessage.slice(0, 100)}...`;
    await prisma.conversationHistory.create({
      data: { sessionId, summary },
    });
  } catch {
    // best-effort; don't throw
  }
}

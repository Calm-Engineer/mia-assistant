import { getGmailClient, withRateLimitRetry } from '@/lib/gmail';
import { prisma } from '@/lib/prisma';
import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const USER_ID = 'me';

function maskCred(s: string | undefined): string {
  if (s == null || s === '') return '(empty)';
  if (s.length <= 10) return `${s.slice(0, 10)} (len=${s.length})`;
  return `${s.slice(0, 10)}...`;
}

function logGmailOAuthCreds(context: string): void {
  console.error(`[email-tools] ${context} — OAuth2 credentials (masked):`, {
    GMAIL_CLIENT_ID: maskCred(process.env.GMAIL_CLIENT_ID),
    GMAIL_CLIENT_SECRET: maskCred(process.env.GMAIL_CLIENT_SECRET),
    GMAIL_REFRESH_TOKEN: maskCred(process.env.GMAIL_REFRESH_TOKEN),
  });
}

function logGmailError(context: string, err: unknown): void {
  const e = err as { code?: number; message?: string; response?: { data?: unknown; status?: number }; stack?: string };
  console.error(`[email-tools] ${context} — Google API error:`, {
    message: err instanceof Error ? err.message : String(err),
    code: e?.code,
    responseStatus: e?.response?.status,
    responseData: e?.response?.data,
    stack: err instanceof Error ? err.stack : undefined,
  });
  logGmailOAuthCreds(context);
}

export interface Email {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  body?: string;
  date: string;
  labelIds: string[];
}

function parseMessageToEmail(msg: {
  id?: string | null;
  threadId?: string | null;
  payload?: { headers?: Array<{ name?: string; value?: string }>; body?: { data?: string }; parts?: Array<{ body?: { data?: string }; mimeType?: string }> };
  snippet?: string | null;
  labelIds?: string[] | null;
}): Email {
  const headers = msg.payload?.headers ?? [];
  const getHeader = (name: string) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
  let body = '';
  if (msg.payload?.body?.data) {
    body = Buffer.from(msg.payload.body.data, 'base64').toString('utf-8');
  } else if (msg.payload?.parts?.[0]?.body?.data) {
    body = Buffer.from(msg.payload.parts[0].body!.data!, 'base64').toString('utf-8');
  }
  return {
    id: msg.id ?? '',
    threadId: msg.threadId ?? '',
    from: getHeader('From'),
    to: getHeader('To'),
    subject: getHeader('Subject'),
    snippet: msg.snippet ?? '',
    body: body || undefined,
    date: getHeader('Date'),
    labelIds: msg.labelIds ?? [],
  };
}

/** 1. Fetch last N emails from Gmail (inbox, last 3 days). */
export async function readEmails(count: number): Promise<{ success: boolean; emails?: Email[]; error?: string }> {
  try {
    const gmail = getGmailClient();
    const afterUnix = Math.floor((Date.now() - 3 * 24 * 60 * 60 * 1000) / 1000);
    const list = await withRateLimitRetry(() =>
      gmail.users.messages.list({
        userId: USER_ID,
        maxResults: 5,
        q: `in:inbox after:${afterUnix}`,
      })
    );
    const messageList = list.data.messages ?? [];
    const ids = messageList.filter((m): m is { id: string; threadId?: string } => Boolean(m?.id));
    const results = await Promise.all(
      ids.map((m) =>
        withRateLimitRetry(() =>
          gmail.users.messages.get({
            userId: USER_ID,
            id: m.id,
            format: 'metadata',
            metadataHeaders: ['From', 'To', 'Subject', 'Date'],
          })
        )
      )
    );
    const emails = results.map((r) => parseMessageToEmail(r.data as Parameters<typeof parseMessageToEmail>[0]));
    return { success: true, emails };
  } catch (err) {
    logGmailError('readEmails', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 2. Summarize emails using GPT-4o */
export async function summarizeEmails(emails: Email[]): Promise<{ success: boolean; summaries?: string[]; error?: string }> {
  if (emails.length === 0) return { success: true, summaries: [] };
  try {
    const text = emails
      .map(
        (e, i) =>
          `[${i + 1}] From: ${e.from} | Subject: ${e.subject} | Snippet: ${e.snippet}${e.body ? ` | Body (excerpt): ${e.body.slice(0, 500)}` : ''}`
      )
      .join('\n');
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You summarize each email in one short line. Return only the list of summaries, one per line, no numbering.',
        },
        { role: 'user', content: text },
      ],
    });
    const content = res.choices[0]?.message?.content ?? '';
    const summaries = content.split('\n').filter(Boolean).slice(0, emails.length);
    return { success: true, summaries };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 3. Draft a professional reply for an email */
export async function draftReply(emailId: string, instruction: string): Promise<{ success: boolean; draft?: string; error?: string }> {
  try {
    const gmail = getGmailClient();
    const msg = await withRateLimitRetry(() =>
      gmail.users.messages.get({ userId: USER_ID, id: emailId, format: 'full' })
    );
    const email = parseMessageToEmail(msg.data as Parameters<typeof parseMessageToEmail>[0]);
    const res = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You draft a professional, concise email reply. Output only the reply body, no subject line or headers.',
        },
        {
          role: 'user',
          content: `Original from ${email.from}, subject: ${email.subject}. Snippet: ${email.snippet}. User instruction: ${instruction}. Draft reply:`,
        },
      ],
    });
    const draft = res.choices[0]?.message?.content?.trim();
    return draft ? { success: true, draft } : { success: false, error: 'No draft generated' };
  } catch (err) {
    logGmailError('draftReply', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

function buildRawMessage(to: string, subject: string, body: string): string {
  const lines = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
  ];
  const raw = lines.join('\r\n');
  return Buffer.from(raw, 'utf-8').toString('base64url');
}

/** 4. Send email via Gmail and store in Prisma */
export async function sendEmail(to: string, subject: string, body: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const gmail = getGmailClient();
    const raw = buildRawMessage(to, subject, body);
    const sent = await withRateLimitRetry(() =>
      gmail.users.messages.send({
        userId: USER_ID,
        requestBody: { raw },
      })
    );
    const messageId = sent.data.id ?? undefined;
    if (messageId) {
      await prisma.emailRecord.create({
        data: {
          gmailId: messageId,
          threadId: sent.data.threadId ?? undefined,
          to,
          subject,
          snippet: body.slice(0, 500),
          label: 'SENT',
        },
      });
    }
    return { success: true, messageId };
  } catch (err) {
    logGmailError('sendEmail', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 5. Search inbox by keyword */
export async function searchEmails(query: string): Promise<{ success: boolean; emails?: Email[]; error?: string }> {
  try {
    const gmail = getGmailClient();
    const list = await withRateLimitRetry(() =>
      gmail.users.messages.list({
        userId: USER_ID,
        maxResults: 20,
        q: query,
      })
    );
    const messages = list.data.messages ?? [];
    const emails: Email[] = [];
    for (const m of messages) {
      if (!m.id) continue;
      const full = await withRateLimitRetry(() =>
        gmail.users.messages.get({ userId: USER_ID, id: m.id!, format: 'full' })
      );
      emails.push(parseMessageToEmail(full.data as Parameters<typeof parseMessageToEmail>[0]));
    }
    return { success: true, emails };
  } catch (err) {
    logGmailError('searchEmails', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 6. Mark email as read */
export async function markAsRead(emailId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const gmail = getGmailClient();
    await withRateLimitRetry(() =>
      gmail.users.messages.modify({
        userId: USER_ID,
        id: emailId,
        requestBody: { removeLabelIds: ['UNREAD'] },
      })
    );
    return { success: true };
  } catch (err) {
    logGmailError('markAsRead', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 7. Return exact count of unread inbox emails via the Labels API. */
export async function getUnreadCount(): Promise<{ success: boolean; count?: number; error?: string }> {
  try {
    const gmail = getGmailClient();
    const label = await withRateLimitRetry(() =>
      gmail.users.labels.get({ userId: USER_ID, id: 'INBOX' })
    );
    const count = label.data.messagesUnread ?? 0;
    return { success: true, count };
  } catch (err) {
    logGmailError('getUnreadCount', err);
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

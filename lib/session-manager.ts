import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";

interface Session {
  id: string;
  createdAt: Date;
  lastActiveAt: Date;
  requestCount: number;
}

// In-memory store (resets on server restart — acceptable for local dev)
const sessions = new Map<string, Session>();

const RATE_LIMIT_RPM = parseInt(process.env.RATE_LIMIT_RPM ?? "30", 10);
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour inactivity → expire

export type SessionContext = {
  sessionId: string;
  recentSummaries: string[];
  messageCount: number;
};

/** Load session context for MEMO: recent conversation summaries from DB. */
export async function getSessionContext(sessionId: string): Promise<SessionContext> {
  touch(sessionId);
  const session = sessions.get(sessionId);
  const messageCount = session?.requestCount ?? 0;
  const recent = await prisma.conversationHistory.findMany({
    where: { sessionId },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { summary: true },
  });
  return {
    sessionId,
    recentSummaries: recent.map((r) => r.summary),
    messageCount,
  };
}

/** Merge session context into params for MEMO agent. */
export function mergeSessionContextIntoParams(
  params: Record<string, unknown>,
  context: SessionContext
): Record<string, unknown> {
  return {
    ...params,
    sessionId: context.sessionId,
    recentConversationSummaries: context.recentSummaries,
    messageCountInSession: context.messageCount,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/** Create or refresh a session and return its ID. */
export function getOrCreateSession(existingId?: string): string {
  if (existingId && sessions.has(existingId)) {
    touch(existingId);
    return existingId;
  }
  const id = randomUUID();
  sessions.set(id, {
    id,
    createdAt: new Date(),
    lastActiveAt: new Date(),
    requestCount: 0,
  });
  return id;
}

/** Returns true if the session is within its rate limit. */
export function checkRateLimit(sessionId: string): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;

  const now = Date.now();
  const windowStart = now - 60_000; // last 60 seconds

  // Simple sliding-window approximation using request count reset per minute
  if (session.lastActiveAt.getTime() < windowStart) {
    session.requestCount = 0; // reset window
  }

  if (session.requestCount >= RATE_LIMIT_RPM) return false;

  session.requestCount++;
  session.lastActiveAt = new Date();
  return true;
}

/** Return a snapshot of all active sessions (for admin/debug). */
export function getActiveSessions(): Session[] {
  pruneExpired();
  // ✅ Fixed: use Array.from() so the Map iterator works in all TS targets
  return Array.from(sessions.values()).map((s) => ({ ...s }));
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function touch(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (s) s.lastActiveAt = new Date();
}

function pruneExpired(): void {
  const cutoff = Date.now() - SESSION_TTL_MS;
  // ✅ Fixed: Array.from() instead of direct Map iteration
  Array.from(sessions.entries()).forEach(([id, session]) => {
    if (session.lastActiveAt.getTime() < cutoff) {
      sessions.delete(id);
    }
  });
}
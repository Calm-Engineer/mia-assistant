/**
 * In-memory rate limit: max N requests per window per key.
 * Suitable for single-instance deployment; use Redis for multi-instance.
 */
const LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS_PER_SESSION = 30;

const store = new Map<string, number[]>();

function prune(timestamps: number[]): number[] {
  const cutoff = Date.now() - LIMIT_WINDOW_MS;
  return timestamps.filter((t) => t > cutoff);
}

export function checkRateLimit(sessionId: string): { ok: boolean; remaining: number } {
  const now = Date.now();
  let timestamps = store.get(sessionId) ?? [];
  timestamps = prune(timestamps);
  if (timestamps.length >= MAX_REQUESTS_PER_SESSION) {
    return { ok: false, remaining: 0 };
  }
  timestamps.push(now);
  store.set(sessionId, timestamps);
  return { ok: true, remaining: MAX_REQUESTS_PER_SESSION - timestamps.length };
}

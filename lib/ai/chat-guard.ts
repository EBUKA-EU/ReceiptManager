// Shared input limits and rate limiting for the AI chat endpoints.
//
// Every chat request is a paid model call, and the visitor assistant is open
// to anyone, so cap how often one caller can ask and how much text one request
// can send. The limiter lives in memory per server instance (like the other
// limiters in lib/security), so it slows abuse down rather than being a hard
// global quota.

export const CHAT_MESSAGE_MAX_LENGTH = 1200;
export const CHAT_HISTORY_MAX_ENTRIES = 8;
export const CHAT_RATE_LIMIT_MAX_REQUESTS = 20;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

// Keeps only well-formed entries, the most recent few, each cut to the same
// length limit as a new message.
export function sanitizeChatHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(
      (entry): entry is ChatMessage =>
        typeof entry === 'object' &&
        entry !== null &&
        (entry.role === 'user' || entry.role === 'assistant') &&
        typeof entry.content === 'string'
    )
    .slice(-CHAT_HISTORY_MAX_ENTRIES)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.slice(0, CHAT_MESSAGE_MAX_LENGTH),
    }));
}

const requestLog = new Map<string, number[]>();

// retryAfterSeconds is 0 when the request is allowed.
export type ChatRateLimitResult = { allowed: boolean; retryAfterSeconds: number };

// Sliding window: at most CHAT_RATE_LIMIT_MAX_REQUESTS per window per key.
export function checkChatRateLimit(key: string, now: number = Date.now()): ChatRateLimitResult {
  const windowStart = now - CHAT_RATE_LIMIT_WINDOW_MS;
  const recent = (requestLog.get(key) ?? []).filter((time) => time > windowStart);

  if (recent.length >= CHAT_RATE_LIMIT_MAX_REQUESTS) {
    requestLog.set(key, recent);
    const retryAfterMs = recent[0] + CHAT_RATE_LIMIT_WINDOW_MS - now;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
  }

  recent.push(now);
  requestLog.set(key, recent);

  // Drop idle keys now and then so the map cannot grow without bound.
  if (requestLog.size > 10_000) {
    for (const [storedKey, times] of requestLog) {
      if (times[times.length - 1] <= windowStart) requestLog.delete(storedKey);
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetChatRateLimitForTests(): void {
  requestLog.clear();
}

// Best-effort caller address for anonymous visitors (Vercel sets these headers).
export function getClientIp(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

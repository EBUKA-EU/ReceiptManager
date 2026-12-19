// Shared input limits and rate limiting for the AI chat endpoints.
//
// Every chat request is a paid model call, and the visitor assistant is open
// to anyone, so cap how often one caller can ask and how much text one request
// can send. The count is shared by every server instance.

import { consumeRateLimit } from '@/lib/security/shared-rate-limit';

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

// retryAfterSeconds is 0 when the request is allowed.
export type ChatRateLimitResult = { allowed: boolean; retryAfterSeconds: number };

// At most CHAT_RATE_LIMIT_MAX_REQUESTS per sliding window per key.
export async function checkChatRateLimit(key: string): Promise<ChatRateLimitResult> {
  const retryAfterMs = await consumeRateLimit(`chat:${key}`, {
    max: CHAT_RATE_LIMIT_MAX_REQUESTS,
    windowMs: CHAT_RATE_LIMIT_WINDOW_MS,
  });

  return { allowed: retryAfterMs === 0, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
}

// Best-effort caller address for anonymous visitors (Vercel sets these headers).
export function getClientIp(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

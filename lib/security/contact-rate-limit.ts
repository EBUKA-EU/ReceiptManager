// Server-only: one contact message every five minutes per sender, counted in
// the database so every server shares the same count.

import { consumeRateLimit, refundRateLimit } from '@/lib/security/shared-rate-limit';

/** 5 minutes in milliseconds. */
export const CONTACT_COOLDOWN_MS = 5 * 60 * 1000;

/** Signed-in senders are counted by user ID, guests by IP address. */
export function contactRateLimitKey(userId: string | null, ip: string): string {
  return userId ? `contact:user:${userId}` : `contact:ip:${ip}`;
}

/**
 * Counts one message. Returns 0 when it is allowed, otherwise the milliseconds
 * until the next one is.
 */
export function consumeContactRateLimit(key: string): Promise<number> {
  return consumeRateLimit(key, { max: 1, windowMs: CONTACT_COOLDOWN_MS });
}

/** Lets the sender try again at once when their message could not be saved. */
export const refundContactRateLimit = refundRateLimit;

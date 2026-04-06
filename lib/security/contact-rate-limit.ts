/**
 * In-memory rate limiter for the contact form endpoint.
 *
 * Enforces a 5-minute cooldown between successful submissions.
 * Keys on user ID for authenticated users and IP address for guests.
 */

/** 5 minutes in milliseconds. */
export const CONTACT_COOLDOWN_MS = 5 * 60 * 1000;

interface ContactRateLimitEntry {
  /** Timestamp (ms) of the last accepted submission. */
  lastSubmittedAt: number;
}

/** Keyed by userId or IP address. */
const store = new Map<string, ContactRateLimitEntry>();

export interface ContactRateLimitResult {
  allowed: boolean;
  /** Milliseconds remaining in the cooldown (only set when blocked). */
  retryAfterMs?: number;
}

/**
 * Resolve a rate-limit key from the request context.
 * Authenticated users are keyed by user ID; guests by IP address.
 */
export function resolveContactRateLimitKey(
  userId: string | null,
  ip: string | null
): string | null {
  if (userId) return `user:${userId}`;
  if (ip) return `ip:${ip}`;
  return null;
}

/**
 * Check whether the caller is allowed to submit a contact message.
 */
export function checkContactRateLimit(key: string): ContactRateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry) {
    return { allowed: true };
  }

  const elapsed = now - entry.lastSubmittedAt;

  if (elapsed < CONTACT_COOLDOWN_MS) {
    return { allowed: false, retryAfterMs: CONTACT_COOLDOWN_MS - elapsed };
  }

  return { allowed: true };
}

/**
 * Record a successful contact form submission so the cooldown starts.
 */
export function recordContactSubmission(key: string): void {
  store.set(key, { lastSubmittedAt: Date.now() });
}

/**
 * Remove expired entries to prevent unbounded memory growth.
 */
export function evictExpiredContactEntries(): void {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now - entry.lastSubmittedAt >= CONTACT_COOLDOWN_MS) {
      store.delete(key);
    }
  }
}

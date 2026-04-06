/**
 * In-memory rate limiter for the contact form endpoint.
 *
 * Enforces a 5-minute cooldown between successful submissions.
 * Keys on user ID for authenticated users and IP address for guests.
 *
 * The Map is module-level so it survives across requests inside the same
 * Node.js process.  It is intentionally NOT shared across pods / workers;
 * for multi-instance deployments a Redis or Supabase-KV store would be used.
 */

/** 5 minutes in milliseconds. */
export const CONTACT_COOLDOWN_MS = 5 * 60 * 1000;

interface ContactRateLimitEntry {
  /** Timestamp (ms) of the last accepted submission. */
  lastSubmittedAt: number;
  /** True while a request has passed the check but hasn't completed yet. */
  inFlight: boolean;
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
 *
 * When allowed, the entry is immediately stamped and `inFlight` is set to
 * true so that concurrent requests for the same key are blocked until the
 * first one either commits (`recordContactSubmission`) or rolls back
 * (`releaseContactInFlight`).
 */
export function checkContactRateLimit(key: string): ContactRateLimitResult {
  // Opportunistically evict expired entries to prevent unbounded growth.
  evictExpiredContactEntries();

  const now = Date.now();
  const entry = store.get(key);

  if (!entry) {
    store.set(key, { lastSubmittedAt: now, inFlight: true });
    return { allowed: true };
  }

  if (entry.inFlight) {
    return { allowed: false, retryAfterMs: CONTACT_COOLDOWN_MS };
  }

  const elapsed = now - entry.lastSubmittedAt;

  if (elapsed < CONTACT_COOLDOWN_MS) {
    return { allowed: false, retryAfterMs: CONTACT_COOLDOWN_MS - elapsed };
  }

  store.set(key, { lastSubmittedAt: now, inFlight: true });
  return { allowed: true };
}

/**
 * Record a successful contact form submission so the cooldown starts.
 * Releases the in-flight lock.
 */
export function recordContactSubmission(key: string): void {
  const entry = store.get(key);
  if (entry) {
    store.set(key, { ...entry, inFlight: false });
  }
}

/**
 * Release the in-flight lock without starting the cooldown.
 * Call this when a request passed `checkContactRateLimit` but ultimately
 * failed (e.g. DB insert error) so the cooldown window isn't consumed.
 */
export function releaseContactInFlight(key: string): void {
  const entry = store.get(key);
  if (!entry) return;
  // Evict entirely so the next attempt is treated as fresh.
  store.delete(key);
}

/**
 * Remove expired entries to prevent unbounded memory growth.
 */
export function evictExpiredContactEntries(): void {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (!entry.inFlight && now - entry.lastSubmittedAt >= CONTACT_COOLDOWN_MS) {
      store.delete(key);
    }
  }
}

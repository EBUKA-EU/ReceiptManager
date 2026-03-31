/**
 * Per-user in-memory rate limiter for the receipt creation endpoint.
 *
 * Cooldown windows by plan (time that must pass between successful creates):
 *   - free      → 2 minutes (120 000 ms)
 *   - pro       → 1 minute (60 000 ms)
 *   - enterprise→ 1 minute (60 000 ms — same as pro)
 *
 * The Map is module-level so it survives across requests inside the same
 * Node.js process.  It is intentionally NOT shared across pods / workers;
 * for multi-instance deployments a Redis or Supabase-KV store would be used.
 */

import type { BillingPlan } from '@/lib/billing/entitlements';

/** Millisecond cooldowns keyed by plan. */
export const RATE_LIMIT_COOLDOWN_MS: Record<BillingPlan, number> = {
  free: 2 * 60 * 1000, // 2 minutes
  pro: 1 * 60 * 1000, // 1 minute
  enterprise: 1 * 60 * 1000, // 1 minute
};

interface RateLimitEntry {
  /** Timestamp (ms) of the last accepted (non-blocked) request. */
  lastAllowedAt: number;
  /** How many times this user has been rate-limited without a successful request. */
  blockedCount: number;
  /** True while a request has passed the check but hasn't completed yet (in-flight lock). */
  inFlight: boolean;
}

/** userId → last-request data. */
const store = new Map<string, RateLimitEntry>();

export interface RateLimitResult {
  allowed: boolean;
  /** How many ms remain before the user can try again (only set when !allowed). */
  retryAfterMs?: number;
  /** Whether this looks like an abuse pattern (repeated rapid attempts). */
  isAbuse: boolean;
}

/**
 * Check whether `userId` is allowed to create a receipt.
 *
 * When allowed, the entry is immediately stamped with the current timestamp
 * and `inFlight` is set to true, acting as an optimistic in-flight lock so
 * that concurrent requests for the same user are blocked until the first one
 * either commits (`recordAllowed`) or rolls back (`releaseInFlight`).
 *
 * Call `recordAllowed` after a *successful* create, or `releaseInFlight` if
 * the create fails, to release the lock.
 */
export function checkRateLimit(userId: string, plan: BillingPlan): RateLimitResult {
  const cooldown = RATE_LIMIT_COOLDOWN_MS[plan] ?? RATE_LIMIT_COOLDOWN_MS.free;
  const now = Date.now();
  const entry = store.get(userId);

  if (!entry) {
    // First-ever attempt — stamp immediately to block concurrent requests.
    store.set(userId, { lastAllowedAt: now, blockedCount: 0, inFlight: true });
    return { allowed: true, isAbuse: false };
  }

  const elapsed = now - entry.lastAllowedAt;

  if (entry.inFlight || elapsed < cooldown) {
    const retryAfterMs = entry.inFlight ? cooldown : cooldown - elapsed;
    // Increment blocked counter so we can detect abuse patterns.
    const nextBlocked = entry.blockedCount + 1;
    store.set(userId, { ...entry, blockedCount: nextBlocked });

    // Treat 3+ consecutive blocked attempts within a single cooldown window
    // as potential abuse so the API can log it.
    const isAbuse = nextBlocked >= 3;

    return { allowed: false, retryAfterMs, isAbuse };
  }

  // Cooldown has passed — stamp now and set in-flight lock.
  store.set(userId, { lastAllowedAt: now, blockedCount: 0, inFlight: true });
  return { allowed: true, isAbuse: false };
}

/**
 * Record that a receipt was successfully created for `userId`.
 * Resets the abuse counter and releases the in-flight lock.
 */
export function recordAllowed(userId: string): void {
  const entry = store.get(userId);
  if (entry) {
    store.set(userId, { ...entry, blockedCount: 0, inFlight: false });
  }
}

/**
 * Release the in-flight lock without updating `lastAllowedAt`.
 * Call this when a request passed `checkRateLimit` but ultimately failed
 * (e.g. validation error, storage failure) so the cooldown window isn't
 * consumed by an unsuccessful attempt.
 */
export function releaseInFlight(userId: string): void {
  const entry = store.get(userId);
  if (!entry) return;

  // Evict the entry entirely — the next attempt should be treated as fresh.
  // This also handles the eviction-on-failure case (suggestion 1).
  store.delete(userId);
}

/**
 * Remove entries whose cooldown has already elapsed.
 * Suitable to call on a periodic schedule (e.g. every few minutes) to
 * prevent unbounded memory growth under high user counts (suggestion 1).
 */
export function evictExpiredEntries(): void {
  const now = Date.now();
  for (const [userId, entry] of store) {
    const cooldown =
      // We don't know the plan here, so use the longest cooldown as the
      // safe upper bound — entries still within any plan's window are kept.
      Math.max(...(Object.values(RATE_LIMIT_COOLDOWN_MS) as number[]));
    if (!entry.inFlight && now - entry.lastAllowedAt >= cooldown) {
      store.delete(userId);
    }
  }
}

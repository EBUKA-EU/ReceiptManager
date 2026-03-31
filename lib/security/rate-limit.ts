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
 * Call `recordAllowed` after a *successful* create to reset the window.
 */
export function checkRateLimit(userId: string, plan: BillingPlan): RateLimitResult {
  const cooldown = RATE_LIMIT_COOLDOWN_MS[plan] ?? RATE_LIMIT_COOLDOWN_MS.free;
  const now = Date.now();
  const entry = store.get(userId);

  if (!entry) {
    // First-ever attempt — not rate limited.
    return { allowed: true, isAbuse: false };
  }

  const elapsed = now - entry.lastAllowedAt;

  if (elapsed < cooldown) {
    const retryAfterMs = cooldown - elapsed;
    // Increment blocked counter so we can detect abuse patterns.
    const nextBlocked = entry.blockedCount + 1;
    store.set(userId, { ...entry, blockedCount: nextBlocked });

    // Treat 3+ consecutive blocked attempts within a single cooldown window
    // as potential abuse so the API can log it.
    const isAbuse = nextBlocked >= 3;

    return { allowed: false, retryAfterMs, isAbuse };
  }

  // Cooldown has passed — the user is allowed but we keep the entry so
  // the next `recordAllowed` call can refresh the timestamp.
  return { allowed: true, isAbuse: false };
}

/**
 * Record that a receipt was successfully created for `userId`.
 * Resets the cooldown window and the abuse counter.
 */
export function recordAllowed(userId: string): void {
  store.set(userId, { lastAllowedAt: Date.now(), blockedCount: 0 });
}

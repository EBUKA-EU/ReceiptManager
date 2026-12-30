/**
 * Rate limiting for creating receipts and replacing receipt files.
 *
 * Cooldown windows by plan (time that must pass between successful creates):
 *   - free      → 2 minutes (120 000 ms)
 *   - pro       → 1 minute (60 000 ms)
 *   - enterprise→ 1 minute (60 000 ms — same as pro)
 *
 * The cooldown is derived from the user's most recent upload recorded in the
 * database, so it is shared by every server instance, survives restarts and
 * only starts after a receipt is actually saved.
 *
 * File replacements and failed AI receipt checks have their own limits, also
 * shared through the database (see shared-rate-limit.ts).
 *
 * Two small in-memory helpers sit alongside these:
 *   - an in-flight lock that stops the same user running two uploads (creates
 *     or file replacements) at once on one instance (the lock expires on its
 *     own so it can never stick);
 *   - a counter of blocked attempts, used only to flag likely abuse in the
 *     audit log.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { BillingPlan } from '@/lib/billing/entitlements';
import { consumeRateLimit, refundRateLimit } from '@/lib/security/shared-rate-limit';
import type { Database } from '@/lib/supabase/types';

/** Millisecond cooldowns keyed by plan. */
export const RATE_LIMIT_COOLDOWN_MS: Record<BillingPlan, number> = {
  free: 2 * 60 * 1000, // 2 minutes
  pro: 1 * 60 * 1000, // 1 minute
  enterprise: 1 * 60 * 1000, // 1 minute
};

/** How long an in-flight lock is honoured before it is treated as stale. */
export const IN_FLIGHT_LOCK_TTL_MS = 2 * 60 * 1000;

/** Blocked attempts within one cooldown window that count as likely abuse. */
const ABUSE_THRESHOLD = 3;

export function getCooldownMs(plan: BillingPlan): number {
  return RATE_LIMIT_COOLDOWN_MS[plan] ?? RATE_LIMIT_COOLDOWN_MS.free;
}

/**
 * Milliseconds left before `plan` may create another receipt, given when the
 * last receipt was created. Returns 0 when there is no cooldown.
 */
export function getCooldownRemainingMs(
  lastCreatedAt: string | null | undefined,
  plan: BillingPlan,
  now: number = Date.now()
): number {
  if (!lastCreatedAt) return 0;

  const createdAtMs = new Date(lastCreatedAt).getTime();
  if (Number.isNaN(createdAtMs)) return 0;

  const remaining = createdAtMs + getCooldownMs(plan) - now;
  // Never report more than one full window, even if the clock is skewed.
  return Math.min(Math.max(remaining, 0), getCooldownMs(plan));
}

/**
 * Looks up the user's most recent upload (recorded even if its receipt was
 * deleted since, so deleting does not skip the cooldown) and returns how long
 * is left.
 */
export async function getUploadCooldownRemainingMs(
  supabase: SupabaseClient<Database>,
  userId: string,
  plan: BillingPlan
): Promise<{ remainingMs: number; error: Error | null }> {
  const { data, error } = await supabase
    .from('receipt_uploads')
    .select('created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { remainingMs: 0, error: new Error(error.message) };
  }

  return { remainingMs: getCooldownRemainingMs(data?.created_at, plan), error: null };
}

// ---------------------------------------------------------------------------
// In-flight lock (per instance)
// ---------------------------------------------------------------------------

/** userId → time the lock was taken. */
const inFlight = new Map<string, number>();

/**
 * Takes the in-flight lock for `userId`. Returns false when another upload
 * for the same user is already running. Always pair a successful call with
 * `releaseInFlight` in a `finally` block.
 */
export function tryAcquireInFlight(userId: string, now: number = Date.now()): boolean {
  const lockedAt = inFlight.get(userId);
  if (lockedAt !== undefined && now - lockedAt < IN_FLIGHT_LOCK_TTL_MS) {
    return false;
  }

  inFlight.set(userId, now);
  return true;
}

export function releaseInFlight(userId: string): void {
  inFlight.delete(userId);
}

// ---------------------------------------------------------------------------
// File replacement and AI check limits (shared by every instance)
// ---------------------------------------------------------------------------

export const FILE_REPLACEMENT_MAX = 5;
export const FILE_REPLACEMENT_WINDOW_MS = 10 * 60 * 1000;

/**
 * Counts a file replacement attempt against the user's limit. Returns 0 when
 * it is allowed, otherwise the milliseconds until the next one is. Attempts
 * count even if they fail later, because each can cost a paid AI check.
 */
export function consumeFileReplacement(userId: string): Promise<number> {
  return consumeRateLimit(`replace:${userId}`, {
    max: FILE_REPLACEMENT_MAX,
    windowMs: FILE_REPLACEMENT_WINDOW_MS,
  });
}

export const FAILED_AI_CHECK_MAX = 10;
export const FAILED_AI_CHECK_WINDOW_MS = 60 * 60 * 1000;

/**
 * Call before each paid AI receipt check. Returns 0 when it may run, otherwise
 * the milliseconds until the next one may. The upload cooldown only starts
 * once a receipt is saved, so without this a rejected file could be retried
 * nonstop. Call `refundAiCheck` when the file passes, so only rejected or
 * failed checks use up the limit.
 */
export function consumeAiCheck(userId: string): Promise<number> {
  return consumeRateLimit(`ai-check:${userId}`, {
    max: FAILED_AI_CHECK_MAX,
    windowMs: FAILED_AI_CHECK_WINDOW_MS,
  });
}

export function refundAiCheck(userId: string): Promise<void> {
  return refundRateLimit(`ai-check:${userId}`);
}

/** Response body for a user who has used up their failed AI checks. */
export function aiCheckLimitBody(retryAfterMs: number) {
  const minutes = Math.ceil(retryAfterMs / 60_000);
  return {
    error: 'Too Many Requests',
    message: `Too many files could not be verified as receipts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    code: 'AI_CHECK_LIMIT_EXCEEDED',
    retry_after_ms: retryAfterMs,
  };
}

// ---------------------------------------------------------------------------
// Abuse detection (per instance, best effort)
// ---------------------------------------------------------------------------

interface BlockedEntry {
  count: number;
  firstBlockedAt: number;
}

const blockedAttempts = new Map<string, BlockedEntry>();

/** Above this many tracked users, stale entries are pruned to bound memory. */
const MAX_TRACKED_BLOCKED_USERS = 10_000;

function pruneBlockedAttempts(now: number): void {
  const longestCooldown = Math.max(...Object.values(RATE_LIMIT_COOLDOWN_MS));
  for (const [userId, entry] of blockedAttempts) {
    if (now - entry.firstBlockedAt >= longestCooldown) {
      blockedAttempts.delete(userId);
    }
  }
}

/**
 * Records a blocked attempt and returns true once the user has been blocked
 * `ABUSE_THRESHOLD` or more times within a single cooldown window.
 */
export function recordBlockedAttempt(
  userId: string,
  plan: BillingPlan,
  now: number = Date.now()
): boolean {
  const entry = blockedAttempts.get(userId);
  const isFresh = !entry || now - entry.firstBlockedAt >= getCooldownMs(plan);
  const next: BlockedEntry = isFresh
    ? { count: 1, firstBlockedAt: now }
    : { count: entry.count + 1, firstBlockedAt: entry.firstBlockedAt };

  if (blockedAttempts.size >= MAX_TRACKED_BLOCKED_USERS) {
    pruneBlockedAttempts(now);
  }

  blockedAttempts.set(userId, next);
  return next.count >= ABUSE_THRESHOLD;
}

export function clearBlockedAttempts(userId: string): void {
  blockedAttempts.delete(userId);
}

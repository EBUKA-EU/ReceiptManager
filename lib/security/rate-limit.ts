/**
 * Rate limiting for creating receipts and replacing receipt files.
 *
 * Cooldown windows by plan (time that must pass between successful creates):
 *   - free      → 2 minutes (120 000 ms)
 *   - pro       → 1 minute (60 000 ms)
 *   - enterprise→ 1 minute (60 000 ms — same as pro)
 *
 * The cooldown is derived from the user's most recent receipt in the
 * database, so it is shared by every server instance, survives restarts and
 * only starts after a receipt is actually saved.
 *
 * Three small in-memory helpers sit alongside it:
 *   - an in-flight lock that stops the same user running two uploads (creates
 *     or file replacements) at once on one instance (the lock expires on its
 *     own so it can never stick);
 *   - a cap on how often a user can replace receipt files;
 *   - a counter of blocked attempts, used only to flag likely abuse in the
 *     audit log.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { BillingPlan } from '@/lib/billing/entitlements';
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
 * Looks up the user's most recent receipt (soft-deleted ones included, so
 * deleting a receipt does not skip the cooldown) and returns how long is left.
 */
export async function getUploadCooldownRemainingMs(
  supabase: SupabaseClient<Database>,
  userId: string,
  plan: BillingPlan
): Promise<{ remainingMs: number; error: Error | null }> {
  const { data, error } = await supabase
    .from('receipts')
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
// File replacement limit (per instance)
// ---------------------------------------------------------------------------

export const FILE_REPLACEMENT_MAX = 5;
export const FILE_REPLACEMENT_WINDOW_MS = 10 * 60 * 1000;

/** userId → times of recent file replacement attempts, oldest first. */
const fileReplacements = new Map<string, number[]>();

/** Above this many tracked users, expired entries are pruned to bound memory. */
const MAX_TRACKED_REPLACEMENT_USERS = 10_000;

/**
 * Counts a file replacement attempt against the user's limit. Returns 0 when
 * it is allowed, otherwise the milliseconds until the next one is. Attempts
 * count even if they fail later, because each can cost a paid AI check.
 */
export function consumeFileReplacement(userId: string, now: number = Date.now()): number {
  const windowStart = now - FILE_REPLACEMENT_WINDOW_MS;
  const recent = (fileReplacements.get(userId) ?? []).filter((time) => time > windowStart);

  if (recent.length >= FILE_REPLACEMENT_MAX) {
    return recent[0] + FILE_REPLACEMENT_WINDOW_MS - now;
  }

  if (fileReplacements.size >= MAX_TRACKED_REPLACEMENT_USERS) {
    for (const [trackedUserId, times] of fileReplacements) {
      if (times[times.length - 1] <= windowStart) fileReplacements.delete(trackedUserId);
    }
  }

  fileReplacements.set(userId, [...recent, now]);
  return 0;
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

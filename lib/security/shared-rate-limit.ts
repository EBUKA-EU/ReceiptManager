// Server-only: sliding-window rate limits counted in the database, so every
// server instance shares one count and restarts do not clear it.
//
// The counting happens in public.consume_rate_limit (migration
// 20261219010000_shared_rate_limits.sql). If that call fails, for example because the
// migration has not been run yet, the request is counted in this instance's
// memory instead, so a limit always applies.

import { createServiceRoleClient } from '@/lib/supabase/admin';

export type RateLimit = { max: number; windowMs: number };

/** key → times of recent requests, oldest first. Used only as the fallback. */
const localHits = new Map<string, number[]>();

/** Above this many tracked keys, idle ones are pruned to bound memory. */
const MAX_LOCAL_KEYS = 10_000;

/**
 * In-memory version of public.consume_rate_limit. Returns 0 when the request
 * is allowed, otherwise the milliseconds until the next one is.
 */
export function consumeLocalRateLimit(
  key: string,
  { max, windowMs }: RateLimit,
  now: number = Date.now()
): number {
  const recent = (localHits.get(key) ?? []).filter((time) => time > now - windowMs);

  if (recent.length >= max) {
    return recent[0] + windowMs - now;
  }

  if (localHits.size >= MAX_LOCAL_KEYS) {
    for (const [storedKey, times] of localHits) {
      if (times.length === 0 || times[times.length - 1] <= now - windowMs) {
        localHits.delete(storedKey);
      }
    }
  }

  localHits.set(key, [...recent, now]);
  return 0;
}

/**
 * Counts one request against `key`. Returns 0 when it is allowed, otherwise
 * the milliseconds until the next one is.
 */
export async function consumeRateLimit(key: string, limit: RateLimit): Promise<number> {
  try {
    const { data, error } = await createServiceRoleClient().rpc('consume_rate_limit', {
      p_key: key,
      p_max: limit.max,
      p_window_ms: limit.windowMs,
    });
    if (error) throw new Error(error.message);
    if (typeof data !== 'number') throw new Error('Unexpected consume_rate_limit result.');
    return data;
  } catch (error) {
    console.error('Shared rate limit unavailable, using the in-memory count:', error);
    return consumeLocalRateLimit(key, limit);
  }
}

/** Gives back the most recent request counted against `key`. Never throws. */
export async function refundRateLimit(key: string): Promise<void> {
  // Empty unless the request was counted by the fallback.
  localHits.get(key)?.pop();

  try {
    const { error } = await createServiceRoleClient().rpc('refund_rate_limit', { p_key: key });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error('Failed to refund a rate limit:', error);
  }
}

export function resetLocalRateLimitsForTests(): void {
  localHits.clear();
}

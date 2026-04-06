import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkContactRateLimit,
  CONTACT_COOLDOWN_MS,
  evictExpiredContactEntries,
  recordContactSubmission,
  releaseContactInFlight,
  resolveContactRateLimitKey,
} from '@/lib/security/contact-rate-limit';

describe('contact rate limiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    // Evict all entries between tests by advancing time past the cooldown.
    vi.useFakeTimers();
    vi.advanceTimersByTime(CONTACT_COOLDOWN_MS + 1);
    evictExpiredContactEntries();
    vi.useRealTimers();
  });

  // --- resolveContactRateLimitKey ---

  it('returns user-prefixed key for authenticated users', () => {
    expect(resolveContactRateLimitKey('uid-123', '1.2.3.4')).toBe('user:uid-123');
  });

  it('returns ip-prefixed key for guests', () => {
    expect(resolveContactRateLimitKey(null, '1.2.3.4')).toBe('ip:1.2.3.4');
  });

  it('returns null when both userId and ip are null', () => {
    expect(resolveContactRateLimitKey(null, null)).toBeNull();
  });

  // --- checkContactRateLimit ---

  it('allows the first submission', () => {
    const result = checkContactRateLimit('user:first');
    expect(result.allowed).toBe(true);
    expect(result.retryAfterMs).toBeUndefined();
    // Clean up so the in-flight lock is released.
    recordContactSubmission('user:first');
  });

  it('blocks a second submission within the cooldown', () => {
    const key = 'user:cooldown';
    checkContactRateLimit(key);
    recordContactSubmission(key);

    const result = checkContactRateLimit(key);
    expect(result.allowed).toBe(false);
    expect(result.retryAfterMs).toBeGreaterThan(0);
    expect(result.retryAfterMs).toBeLessThanOrEqual(CONTACT_COOLDOWN_MS);
  });

  it('allows submission again after the cooldown elapses', () => {
    const key = 'user:elapsed';
    checkContactRateLimit(key);
    recordContactSubmission(key);

    vi.advanceTimersByTime(CONTACT_COOLDOWN_MS);

    const result = checkContactRateLimit(key);
    expect(result.allowed).toBe(true);
    // Clean up.
    recordContactSubmission(key);
  });

  // --- In-flight lock (TOCTOU protection) ---

  it('blocks concurrent requests via in-flight lock', () => {
    const key = 'user:concurrent';
    const first = checkContactRateLimit(key);
    expect(first.allowed).toBe(true);

    // Second call while first is still in-flight should be blocked.
    const second = checkContactRateLimit(key);
    expect(second.allowed).toBe(false);
    expect(second.retryAfterMs).toBe(CONTACT_COOLDOWN_MS);

    // Clean up.
    recordContactSubmission(key);
  });

  it('releases in-flight lock on failure so retry is allowed', () => {
    const key = 'user:fail-retry';
    const first = checkContactRateLimit(key);
    expect(first.allowed).toBe(true);

    // Simulate a failed DB insert.
    releaseContactInFlight(key);

    // Should be treated as fresh — allowed again.
    const retry = checkContactRateLimit(key);
    expect(retry.allowed).toBe(true);
    // Clean up.
    recordContactSubmission(key);
  });

  // --- evictExpiredContactEntries ---

  it('evicts expired entries but keeps active ones', () => {
    const expiredKey = 'user:old';
    const freshKey = 'user:new';

    checkContactRateLimit(expiredKey);
    recordContactSubmission(expiredKey);

    vi.advanceTimersByTime(CONTACT_COOLDOWN_MS);

    checkContactRateLimit(freshKey);
    recordContactSubmission(freshKey);

    evictExpiredContactEntries();

    // Expired key should be evicted — next check is allowed.
    const oldResult = checkContactRateLimit(expiredKey);
    expect(oldResult.allowed).toBe(true);
    recordContactSubmission(expiredKey);

    // Fresh key should still be blocked.
    const newResult = checkContactRateLimit(freshKey);
    expect(newResult.allowed).toBe(false);
  });
});

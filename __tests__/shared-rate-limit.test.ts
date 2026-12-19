// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ createServiceRoleClient: () => ({ rpc }) }));

import {
  consumeLocalRateLimit,
  consumeRateLimit,
  refundRateLimit,
  resetLocalRateLimitsForTests,
} from '@/lib/security/shared-rate-limit';

const LIMIT = { max: 3, windowMs: 60_000 };
const MISSING = { data: null, error: { message: 'Could not find the function' } };

beforeEach(() => {
  rpc.mockReset();
  resetLocalRateLimitsForTests();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('consumeRateLimit', () => {
  it('returns the database answer', async () => {
    rpc.mockResolvedValueOnce({ data: 0, error: null });
    rpc.mockResolvedValueOnce({ data: 4200, error: null });

    expect(await consumeRateLimit('k', LIMIT)).toBe(0);
    expect(await consumeRateLimit('k', LIMIT)).toBe(4200);
    expect(rpc).toHaveBeenCalledWith('consume_rate_limit', {
      p_key: 'k',
      p_max: 3,
      p_window_ms: 60_000,
    });
  });

  it('still applies the limit in memory when the database call fails', async () => {
    rpc.mockResolvedValue(MISSING);

    for (let i = 0; i < LIMIT.max; i += 1) expect(await consumeRateLimit('k', LIMIT)).toBe(0);
    expect(await consumeRateLimit('k', LIMIT)).toBeGreaterThan(0);
    expect(await consumeRateLimit('other', LIMIT)).toBe(0);
  });
});

describe('refundRateLimit', () => {
  it('gives back a request counted in memory and never throws', async () => {
    rpc.mockResolvedValue(MISSING);

    for (let i = 0; i < LIMIT.max; i += 1) await consumeRateLimit('k', LIMIT);
    await refundRateLimit('k');

    expect(await consumeRateLimit('k', LIMIT)).toBe(0);
    expect(await consumeRateLimit('k', LIMIT)).toBeGreaterThan(0);
  });
});

describe('consumeLocalRateLimit', () => {
  it('frees a slot once the oldest request leaves the window', () => {
    const start = 1_000_000;
    for (let i = 0; i < LIMIT.max; i += 1) {
      expect(consumeLocalRateLimit('k', LIMIT, start + i)).toBe(0);
    }
    expect(consumeLocalRateLimit('k', LIMIT, start + 1000)).toBe(59_000);
    expect(consumeLocalRateLimit('k', LIMIT, start + 60_000)).toBe(0);
  });
});

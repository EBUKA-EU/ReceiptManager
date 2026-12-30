// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ createServiceRoleClient: () => ({ rpc }) }));

import {
  CONTACT_COOLDOWN_MS,
  consumeContactRateLimit,
  contactRateLimitKey,
  refundContactRateLimit,
} from '@/lib/security/contact-rate-limit';

beforeEach(() => {
  rpc.mockReset();
});

describe('contact rate limit', () => {
  it('counts signed-in senders by user and guests by address', () => {
    expect(contactRateLimitKey('uid-123', '1.2.3.4')).toBe('contact:user:uid-123');
    expect(contactRateLimitKey(null, '1.2.3.4')).toBe('contact:ip:1.2.3.4');
  });

  it('asks the database, so every server shares one count', async () => {
    rpc.mockResolvedValue({ data: 4200, error: null });

    expect(await consumeContactRateLimit('contact:ip:1.2.3.4')).toBe(4200);
    expect(rpc).toHaveBeenCalledWith('consume_rate_limit', {
      p_key: 'contact:ip:1.2.3.4',
      p_max: 1,
      p_window_ms: CONTACT_COOLDOWN_MS,
    });
  });

  it('gives the attempt back when the message was not saved', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await refundContactRateLimit('contact:ip:1.2.3.4');
    expect(rpc).toHaveBeenCalledWith('refund_rate_limit', { p_key: 'contact:ip:1.2.3.4' });
  });
});

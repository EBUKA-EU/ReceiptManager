// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const serviceUpdates: Record<string, unknown>[] = [];
const userUpdate = vi.fn();
const stripeUpdate = vi.fn();
let saveError: { message: string } | null = null;

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripeServerClient: () => ({
    subscriptions: {
      update: () => stripeUpdate(),
    },
  }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              plan_type: 'pro',
              status: 'active',
              stripe_subscription_id: 'sub_1',
              cancel_at_period_end: false,
              current_period_end: null,
            },
            error: null,
          }),
        }),
      }),
      // Under RLS this would silently update nothing; the route must not use it.
      update: userUpdate,
    }),
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => {
        serviceUpdates.push(values);
        return { eq: async () => ({ error: saveError }) };
      },
    }),
  }),
}));

import { POST } from '@/app/api/stripe/cancel/route';

beforeEach(() => {
  serviceUpdates.length = 0;
  userUpdate.mockReset();
  saveError = null;
  stripeUpdate
    .mockReset()
    .mockResolvedValue({ items: { data: [{ current_period_end: 1_800_000_000 }] } });
});

describe('POST /api/stripe/cancel', () => {
  it('records the scheduled cancellation with the service role', async () => {
    const response = await POST(
      new NextRequest('https://app.example.com/api/stripe/cancel', { method: 'POST' })
    );

    expect(response.status).toBe(200);
    expect(userUpdate).not.toHaveBeenCalled();
    expect(serviceUpdates).toEqual([
      {
        cancel_at_period_end: true,
        current_period_end: new Date(1_800_000_000 * 1000).toISOString(),
      },
    ]);
  });

  it('explains failures without showing the internal error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cancel = async () =>
      (
        await POST(new NextRequest('https://app.example.com/api/stripe/cancel', { method: 'POST' }))
      ).json();

    stripeUpdate.mockRejectedValueOnce(new Error('No such subscription: sub_1'));
    expect((await cancel()).message).toBe('Could not cancel your subscription. Please try again.');

    // Stripe accepted it here, so the user must not be told that it failed.
    saveError = { message: 'relation "subscriptions" does not exist' };
    expect((await cancel()).message).toMatch(/^Your cancellation was sent/);

    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});

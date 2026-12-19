// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const serviceUpdates: Record<string, unknown>[] = [];
const userUpdate = vi.fn();

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripeServerClient: () => ({
    subscriptions: {
      update: async () => ({ items: { data: [{ current_period_end: 1_800_000_000 }] } }),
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
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));

import { POST } from '@/app/api/stripe/cancel/route';

beforeEach(() => {
  serviceUpdates.length = 0;
  userUpdate.mockReset();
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
});

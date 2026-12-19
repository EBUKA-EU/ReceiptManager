// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const createSession = vi.fn();
const billing = vi.hoisted(() => ({ enabled: true }));
let existingSubscription: Record<string, unknown> | null = null;

vi.mock('@/config/billing', () => ({
  get PRO_CHECKOUT_ENABLED() {
    return billing.enabled;
  },
}));

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripeServerClient: () => ({ checkout: { sessions: { create: createSession } } }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1', email: 'a@example.com' } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: existingSubscription, error: null }),
        }),
      }),
    }),
  }),
}));

import { GET } from '@/app/api/stripe/checkout/route';
import { hasLiveSubscription } from '@/lib/stripe/subscription-state';

const checkout = () => GET(new NextRequest('https://app.example.com/api/stripe/checkout'));

beforeEach(() => {
  billing.enabled = true;
  existingSubscription = null;
  createSession.mockReset().mockResolvedValue({ url: 'https://checkout.stripe.com/c/pay/x' });
});

describe('GET /api/stripe/checkout', () => {
  it('returns to pricing without contacting Stripe while checkout is off', async () => {
    billing.enabled = false;

    const response = await checkout();

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('https://app.example.com/pricing');
    expect(createSession).not.toHaveBeenCalled();
  });

  it('sends a user who already pays to manage their subscription', async () => {
    existingSubscription = {
      plan_type: 'pro',
      status: 'active',
      stripe_subscription_id: 'sub_1',
      stripe_customer_id: 'cus_1',
    };

    const response = await checkout();

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('https://app.example.com/dashboard/subscription');
    expect(createSession).not.toHaveBeenCalled();
  });

  it('starts checkout for a free user', async () => {
    existingSubscription = {
      plan_type: 'free',
      status: 'active',
      stripe_subscription_id: null,
      stripe_customer_id: null,
    };

    const response = await checkout();

    expect(response.headers.get('location')).toBe('https://checkout.stripe.com/c/pay/x');
    expect(createSession.mock.calls[0][0]).toMatchObject({ customer_email: 'a@example.com' });
  });

  it('reuses the Stripe customer of a former subscriber', async () => {
    existingSubscription = {
      plan_type: 'pro',
      status: 'canceled',
      stripe_subscription_id: 'sub_old',
      stripe_customer_id: 'cus_1',
    };

    await checkout();

    const params = createSession.mock.calls[0][0];
    expect(params).toMatchObject({ customer: 'cus_1' });
    expect(params).not.toHaveProperty('customer_email');
  });
});

describe('hasLiveSubscription', () => {
  it.each([
    ['active', true],
    ['trialing', true],
    ['past_due', true],
    ['incomplete', true],
    ['canceled', false],
  ])('pro subscription with status %s is live: %s', (status, expected) => {
    expect(hasLiveSubscription({ plan_type: 'pro', status, stripe_subscription_id: 'sub_1' })).toBe(
      expected
    );
  });

  it('ignores the free plan and rows without a Stripe subscription', () => {
    expect(
      hasLiveSubscription({ plan_type: 'free', status: 'active', stripe_subscription_id: null })
    ).toBe(false);
    expect(
      hasLiveSubscription({ plan_type: 'pro', status: 'active', stripe_subscription_id: null })
    ).toBe(false);
    expect(hasLiveSubscription(null)).toBe(false);
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

const updates: Record<string, unknown>[] = [];
const upserts: Record<string, unknown>[] = [];
let event: { type: string; data: { object: unknown } };

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseServiceRoleKey: 'service-key',
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'stripe-signature': 'sig' }),
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripeServerClient: () => ({ webhooks: { constructEvent: () => event } }),
}));

/** A chainable query that resolves terminal calls to `result`. */
function chain(result: unknown) {
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'neq', 'order', 'limit']) builder[m] = () => builder;
  builder.maybeSingle = async () => result;
  builder.single = async () => result;
  return builder;
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      if (table === 'plans') {
        return chain({ data: { id: 'plan-pro', plan_type: 'pro', plan_amount: 19 }, error: null });
      }
      const builder = chain({
        data: { user_id: 'user-1', plan_type: 'pro', cancel_at_period_end: false },
        error: null,
      });
      builder.update = (values: Record<string, unknown>) => {
        updates.push(values);
        return { eq: async () => ({ error: null }) };
      };
      builder.upsert = async (values: Record<string, unknown>) => {
        upserts.push(values);
        return { error: null };
      };
      return builder;
    },
  }),
}));

import { POST } from '@/app/api/webhooks/stripe/route';
import { getInvoiceSubscriptionId, toStoredSubscriptionStatus } from '@/lib/stripe/webhook-helpers';

function send(type: string, object: unknown) {
  event = { type, data: { object } };
  return POST(new Request('https://app.example.com/api/webhooks/stripe', { method: 'POST' }));
}

function subscription(status: string): Partial<Stripe.Subscription> {
  return {
    id: 'sub_1',
    status: status as Stripe.Subscription.Status,
    customer: 'cus_1',
    cancel_at_period_end: false,
    metadata: { user_id: 'user-1', plan: 'pro' },
    items: { data: [{ current_period_start: 1, current_period_end: 2 }] } as never,
  };
}

beforeEach(() => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec';
  updates.length = 0;
  upserts.length = 0;
});

describe('invoice.payment_failed', () => {
  it('keeps the subscription id from the new invoice.parent location', async () => {
    const response = await send('invoice.payment_failed', {
      customer: 'cus_1',
      parent: { subscription_details: { subscription: 'sub_1' } },
      lines: { data: [{ period: { end: 1_800_000_000 } }] },
    });

    expect(response.status).toBe(200);
    expect(updates[0]).toMatchObject({
      status: 'past_due',
      stripe_subscription_id: 'sub_1',
      stripe_customer_id: 'cus_1',
    });
  });

  it('never clears the stored subscription id when the invoice lacks one', async () => {
    await send('invoice.payment_failed', { customer: 'cus_1', lines: { data: [] } });

    expect(updates[0]).toEqual({ status: 'past_due', stripe_customer_id: 'cus_1' });
    expect(updates[0]).not.toHaveProperty('stripe_subscription_id');
  });
});

describe('subscription status sync', () => {
  it.each([
    ['unpaid', 'past_due'],
    ['paused', 'past_due'],
    ['incomplete_expired', 'canceled'],
    ['active', 'active'],
  ])('stores Stripe status %s as %s', async (stripeStatus, stored) => {
    const response = await send('customer.subscription.updated', subscription(stripeStatus));

    expect(response.status).toBe(200);
    expect(upserts[0]).toMatchObject({ status: stored, stripe_subscription_id: 'sub_1' });
  });
});

describe('webhook helpers', () => {
  it('maps every Stripe status to one the database accepts', () => {
    const allowed = ['active', 'trialing', 'past_due', 'canceled', 'incomplete'];
    const stripeStatuses: Stripe.Subscription.Status[] = [
      'active',
      'trialing',
      'past_due',
      'canceled',
      'incomplete',
      'incomplete_expired',
      'unpaid',
      'paused',
    ];

    for (const status of stripeStatuses) {
      expect(allowed).toContain(toStoredSubscriptionStatus(status));
    }
  });

  it('reads the legacy invoice.subscription field as a fallback', () => {
    expect(getInvoiceSubscriptionId({ subscription: 'sub_old' } as never)).toBe('sub_old');
    expect(getInvoiceSubscriptionId({} as never)).toBeUndefined();
  });
});

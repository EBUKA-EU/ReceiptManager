import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getCurrentBillingCycleWindow,
  getCurrentBillingCycleStart,
  isReceiptLimitReached,
  resolveUserEntitlements,
  resolveUserBillingPlan,
} from '@/lib/billing/entitlements';

describe('billing entitlements', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it('returns free when service role env vars are missing', async () => {
    const plan = await resolveUserBillingPlan('user-1');

    expect(plan).toBe('free');
  });

  it('returns pro when subscription is active pro', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              plan_type: 'pro',
              status: 'active',
              current_period_start: '2026-03-10T00:00:00.000Z',
              current_period_end: '2026-04-10T00:00:00.000Z',
            },
          ]),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ monthly_receipt_limit: null }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const plan = await resolveUserBillingPlan('user-1');

    expect(plan).toBe('pro');
  });

  it('returns pro plan for active pro subscription', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              plan_type: 'pro',
              status: 'active',
              current_period_start: '2026-03-10T00:00:00.000Z',
              current_period_end: '2026-04-10T00:00:00.000Z',
            },
          ]),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ monthly_receipt_limit: null }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const plan = await resolveUserBillingPlan('user-1');

    expect(plan).toBe('pro');
  });

  it('returns free when subscription table does not exist yet', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{"code":"42P01","message":"relation \"subscriptions\" does not exist"}', {
        status: 400,
      })
    );

    const plan = await resolveUserBillingPlan('user-1');

    expect(plan).toBe('free');
  });

  it('treats non-active statuses as free plan', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              plan_type: 'pro',
              status: 'canceled',
              current_period_start: '2026-03-10T00:00:00.000Z',
              current_period_end: '2026-04-10T00:00:00.000Z',
            },
          ]),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ monthly_receipt_limit: 22 }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const plan = await resolveUserBillingPlan('user-1');

    expect(plan).toBe('free');
  });

  it('returns database-backed monthly limit in user entitlements', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              plan_type: 'free',
              status: 'active',
              current_period_start: '2026-03-10T00:00:00.000Z',
              current_period_end: '2026-04-10T00:00:00.000Z',
            },
          ]),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ monthly_receipt_limit: 22 }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const entitlements = await resolveUserEntitlements('user-1');
    const fallbackWindow = getCurrentBillingCycleWindow();

    expect(entitlements).toEqual(
      expect.objectContaining({
        plan: 'free',
        monthlyReceiptLimit: 22,
        billingCycleStart: fallbackWindow.billingCycleStart,
        billingCycleEnd: fallbackWindow.billingCycleEnd,
      })
    );
  });

  it('falls back to current month window when subscription period is missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ plan_type: 'free', status: 'active' }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ monthly_receipt_limit: 22 }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const entitlements = await resolveUserEntitlements('user-1');
    const fallbackWindow = getCurrentBillingCycleWindow();

    expect(entitlements.billingCycleStart).toBe(fallbackWindow.billingCycleStart);
    expect(entitlements.billingCycleEnd).toBe(fallbackWindow.billingCycleEnd);
  });

  it('calculates billing cycle start at first day of UTC month', () => {
    const start = getCurrentBillingCycleStart(new Date('2026-03-15T12:30:00.000Z'));

    expect(start).toBe('2026-03-01T00:00:00.000Z');
  });

  it('enforces free plan limit at threshold and above', () => {
    expect(isReceiptLimitReached(21, 22)).toBe(false);
    expect(isReceiptLimitReached(22, 22)).toBe(true);
    expect(isReceiptLimitReached(23, 22)).toBe(true);
  });

  it('does not enforce receipt limit for pro or enterprise', () => {
    expect(isReceiptLimitReached(1000, null)).toBe(false);
  });
});

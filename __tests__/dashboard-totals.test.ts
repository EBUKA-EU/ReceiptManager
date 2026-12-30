// @vitest-environment node
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/lib/supabase/types';

vi.mock('@/lib/billing/entitlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/billing/entitlements')>()),
  resolveUserEntitlements: async () => ({
    plan: 'free',
    monthlyReceiptLimit: 22,
    billingCycleStart: '2026-03-01T00:00:00.000Z',
    billingCycleEnd: '2026-04-01T00:00:00.000Z',
  }),
}));

import { getUserDashboardData } from '@/lib/dashboard/user-queries';

type Row = { amount: number; purchased_at: string; created_at: string; currency?: string };

function fakeSupabase(rows: Row[]) {
  const receipts = rows.map((row, index) => ({
    id: `r${index}`,
    merchant_name: 'Corner Shop',
    category: 'Groceries',
    currency: 'CAD',
    ...row,
  }));

  return {
    from(table: string) {
      const result =
        table === 'profiles'
          ? { data: { created_at: '2025-01-01T00:00:00+00:00' }, error: null }
          : { data: receipts, count: receipts.length, error: null };
      // Every filter returns the same query, and awaiting it gives the rows.
      const query = {
        select: () => query,
        eq: () => query,
        is: () => query,
        gte: () => query,
        lt: () => query,
        order: () => query,
        range: () => query,
        maybeSingle: () => query,
        then: (resolve: (value: typeof result) => unknown) => resolve(result),
      };
      return query;
    },
  } as unknown as SupabaseClient<Database>;
}

async function metricsFor(rows: Row[]) {
  return (await getUserDashboardData(fakeSupabase(rows), 'user-1')).metrics;
}

const originalTimeZone = process.env.TZ;

describe('dashboard "This Month" total', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-03-15T12:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  it('leaves out an old purchase that was uploaded this month', async () => {
    const metrics = await metricsFor([
      {
        amount: 100,
        purchased_at: '2025-12-20T00:00:00+00:00',
        created_at: '2026-03-10T09:00:00+00:00',
      },
      {
        amount: 5,
        purchased_at: '2026-03-10T00:00:00+00:00',
        created_at: '2026-03-10T09:05:00+00:00',
      },
    ]);

    expect(metrics.thisMonthSpend).toBe(5);
    expect(metrics.totalSpend).toBe(105);
  });

  it('leaves out other months, the same month last year and future purchases', async () => {
    const uploaded = '2026-03-10T09:00:00+00:00';
    const metrics = await metricsFor([
      { amount: 1, purchased_at: '2026-02-28T00:00:00+00:00', created_at: uploaded },
      { amount: 2, purchased_at: '2025-03-10T00:00:00+00:00', created_at: uploaded },
      { amount: 4, purchased_at: '2026-04-01T00:00:00+00:00', created_at: uploaded },
    ]);

    expect(metrics.thisMonthSpend).toBe(0);
  });

  it.each(['America/Halifax', 'UTC', 'Asia/Tokyo'])(
    'counts the first and last day of the month when the server runs in %s',
    async (timeZone) => {
      process.env.TZ = timeZone;
      const metrics = await metricsFor([
        {
          amount: 10,
          purchased_at: '2026-03-01T00:00:00+00:00',
          created_at: '2026-03-01T15:00:00+00:00',
        },
        {
          amount: 20,
          purchased_at: '2026-03-31T00:00:00+00:00',
          created_at: '2026-03-31T15:00:00+00:00',
        },
      ]);

      expect(metrics.thisMonthSpend).toBe(30);
    }
  );

  it('adds up only the main currency', async () => {
    const dates = {
      purchased_at: '2026-03-10T00:00:00+00:00',
      created_at: '2026-03-10T09:00:00+00:00',
    };
    const metrics = await metricsFor([
      { amount: 10, ...dates },
      { amount: 20, ...dates },
      { amount: 500, currency: 'USD', ...dates },
    ]);

    expect(metrics.thisMonthSpend).toBe(30);
    expect(metrics.receiptsInOtherCurrencies).toBe(1);
  });
});

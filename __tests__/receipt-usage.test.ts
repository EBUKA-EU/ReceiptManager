// @vitest-environment node
// Uploads must keep counting after their receipts are deleted. These tests act
// as a user whose receipts are all gone but whose uploads are still on record.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const LIMIT = 22;
const CYCLE_START = '2026-12-01T00:00:00.000Z';
const CYCLE_END = '2027-01-01T00:00:00.000Z';

const state = { uploads: 0, lastUploadAt: null as string | null, filters: [] as unknown[][] };

function from(table: string) {
  const isUploads = table === 'receipt_uploads';
  const row = isUploads
    ? state.lastUploadAt && { created_at: state.lastUploadAt }
    : table === 'profiles'
      ? { full_name: 'Test User', role: 'user', created_at: CYCLE_START }
      : null;
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'gte', 'lt', 'order', 'limit', 'range']) {
    query[method] = (...args: unknown[]) => {
      if (isUploads) state.filters.push([method, ...args]);
      return query;
    };
  }
  query.maybeSingle = async () => ({ data: row, error: null });
  query.insert = async () => ({ error: null });
  query.then = (resolve: (value: unknown) => unknown) =>
    resolve({ data: [], count: isUploads ? state.uploads : 0, error: null });
  return query;
}

const client = {
  auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: 'a@example.test' } } }) },
  from,
};

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => client }));
vi.mock('@/lib/supabase/server', () => ({ createServerSupabaseClient: async () => client }));
vi.mock('@/lib/supabase/admin', () => ({ createServiceRoleClient: () => client }));

const validateReceiptFile = vi.fn();
vi.mock('@/config/ai', () => ({ AI_RECEIPT_VALIDATION_ENABLED: true }));
vi.mock('@/lib/ai/validate-receipt', () => ({
  shortReason: (reason: string) => reason,
  validateReceiptFile: (...args: unknown[]) => validateReceiptFile(...args),
}));

vi.mock('@/lib/billing/entitlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/billing/entitlements')>()),
  resolveUserEntitlements: async () => ({
    plan: 'free',
    monthlyReceiptLimit: LIMIT,
    billingCycleStart: CYCLE_START,
    billingCycleEnd: CYCLE_END,
  }),
}));

import { GET as getEntitlements } from '@/app/api/billing/entitlements/route';
import { GET as getCooldown } from '@/app/api/receipts/cooldown/route';
import { POST } from '@/app/api/receipts/route';
import { getUserDashboardData } from '@/lib/dashboard/user-queries';

function upload() {
  const form = new FormData();
  form.append('merchant_name', 'Shop');
  form.append('amount', '4.50');
  form.append('category', 'Other');
  form.append('receipt_file', new File([new Uint8Array([1])], 'r.png', { type: 'image/png' }));
  return POST(
    new NextRequest('https://app.example.com/api/receipts', { method: 'POST', body: form })
  );
}

beforeEach(() => {
  state.uploads = LIMIT;
  state.lastUploadAt = null;
  state.filters = [];
  validateReceiptFile.mockReset();
});

describe('uploads whose receipts were deleted', () => {
  it('still count towards the monthly limit, before any paid AI check', async () => {
    const response = await upload();

    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe('FREE_PLAN_LIMIT_REACHED');
    expect(validateReceiptFile).not.toHaveBeenCalled();
  });

  it('still start the waiting time', async () => {
    state.uploads = 1;
    state.lastUploadAt = new Date(Date.now() - 30_000).toISOString();

    expect((await upload()).status).toBe(429);
    expect((await (await getCooldown()).json()).retry_after_ms).toBeGreaterThan(80_000);
    expect(validateReceiptFile).not.toHaveBeenCalled();
  });

  it('are included in the usage shown to the user', async () => {
    const request = new NextRequest('https://app.example.com/api/billing/entitlements');
    const entitlements = await (await getEntitlements(request)).json();
    const { metrics } = await getUserDashboardData(client as never, 'user-1');

    expect(entitlements).toMatchObject({
      usedThisPeriod: LIMIT,
      remainingThisPeriod: 0,
      isLimitReached: true,
    });
    expect(metrics).toMatchObject({ usedThisMonth: LIMIT, isReceiptCreateBlocked: true });
  });

  it("only count this user's uploads in the current billing period", async () => {
    await upload();

    expect(state.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'user_id', 'user-1'],
        ['gte', 'created_at', CYCLE_START],
        ['lt', 'created_at', CYCLE_END],
      ])
    );
  });
});

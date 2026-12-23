// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

let actorRole = 'owner';
let subscription: Record<string, unknown> | null = null;
const writes: Array<{ table: string; op: string; values: unknown }> = [];

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/supabase/roles', () => ({ resolveUserRole: async () => actorRole }));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'owner-1' } } }) },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            table === 'subscriptions'
              ? { data: subscription, error: null }
              : { data: { full_name: 'Tess Tester' }, error: null },
        }),
        in: async () => ({
          data: [
            { id: 'plan-free', plan_type: 'free' },
            { id: 'plan-pro', plan_type: 'pro' },
          ],
          error: null,
        }),
      }),
      upsert: async (values: unknown) => {
        writes.push({ table, op: 'upsert', values });
        return { error: null };
      },
      insert: async (values: unknown) => {
        writes.push({ table, op: 'insert', values });
        return { error: null };
      },
    }),
  }),
}));

import { POST } from '@/app/api/admin/users/[userId]/plan/route';

function call(action: unknown) {
  return POST(
    new NextRequest('https://app.example.com/api/admin/users/target-1/plan', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
    { params: Promise.resolve({ userId: 'target-1' }) }
  );
}

beforeEach(() => {
  actorRole = 'owner';
  subscription = { plan_type: 'free', status: 'active', stripe_subscription_id: null };
  writes.length = 0;
});

describe('POST /api/admin/users/[userId]/plan', () => {
  it('lets only the owner change plans', async () => {
    actorRole = 'admin';
    expect((await call('grant')).status).toBe(403);
    expect(writes).toEqual([]);
  });

  it('grants Pro without Stripe and records it in the audit log', async () => {
    const response = await call('grant');

    expect(response.status).toBe(200);
    expect(writes[0]).toEqual({
      table: 'subscriptions',
      op: 'upsert',
      values: expect.objectContaining({
        user_id: 'target-1',
        plan_uuid: 'plan-pro',
        status: 'active',
        stripe_subscription_id: null,
        cancel_at_period_end: false,
      }),
    });
    expect(writes[1]).toMatchObject({
      table: 'audit_logs',
      values: { action: 'plan.grant_pro', target_id: 'target-1' },
    });
  });

  it('removes granted Pro', async () => {
    subscription = { plan_type: 'pro', status: 'active', stripe_subscription_id: null };
    expect((await call('revoke')).status).toBe(200);
    expect(writes[0].values).toMatchObject({ plan_uuid: 'plan-free' });
    expect(writes[1].values).toMatchObject({ action: 'plan.revoke_pro' });
  });

  it('never touches users who pay through Stripe', async () => {
    subscription = { plan_type: 'pro', status: 'active', stripe_subscription_id: 'sub_123' };
    const response = await call('revoke');
    expect(response.status).toBe(409);
    expect((await response.json()).message).toContain('Stripe');
    expect(writes).toEqual([]);
  });

  it('refuses repeats and unknown actions', async () => {
    subscription = { plan_type: 'pro', status: 'active', stripe_subscription_id: null };
    expect((await call('grant')).status).toBe(409);
    subscription = { plan_type: 'free', status: 'active', stripe_subscription_id: null };
    expect((await call('revoke')).status).toBe(409);
    expect((await call('upgrade')).status).toBe(400);
    expect(writes).toEqual([]);
  });
});

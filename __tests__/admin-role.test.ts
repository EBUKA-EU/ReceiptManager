// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { highestRole } from '@/lib/supabase/roles';

let targetRoles: string[] = [];
const writes: Array<{ table: string; op: string; values?: unknown }> = [];

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/supabase/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supabase/roles')>()),
  resolveUserRole: async () => 'owner',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'owner-1' } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { full_name: 'Someone' }, error: null }) }),
      }),
    }),
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({ data: targetRoles.map((role) => ({ role })), error: null }),
      }),
      insert: async (values: unknown) => {
        writes.push({ table, op: 'insert', values });
        return { error: null };
      },
      update: (values: unknown) => {
        writes.push({ table, op: 'update', values });
        return { eq: async () => ({ error: null }) };
      },
      delete: () => {
        writes.push({ table, op: 'delete' });
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      },
    }),
  }),
}));

import { POST } from '@/app/api/admin/users/[userId]/role/route';

function call(action: 'grant' | 'revoke') {
  return POST(
    new NextRequest('https://app.example.com/api/admin/users/target-1/role', {
      method: 'POST',
      body: JSON.stringify({ action, role: 'admin' }),
    }),
    { params: Promise.resolve({ userId: 'target-1' }) }
  );
}

beforeEach(() => {
  targetRoles = [];
  writes.length = 0;
});

describe('highestRole', () => {
  it('ranks owner over admin over user', () => {
    expect(highestRole(['user', 'owner', 'admin'])).toBe('owner');
    expect(highestRole(['user', 'admin'])).toBe('admin');
    expect(highestRole(['user'])).toBe('user');
    expect(highestRole([])).toBe('user');
  });
});

describe('POST /api/admin/users/[userId]/role', () => {
  it.each(['grant', 'revoke'] as const)('refuses to %s admin on another owner', async (action) => {
    targetRoles = ['user', 'owner'];
    const response = await call(action);

    expect(response.status).toBe(403);
    expect(writes).toEqual([]);
  });

  it('grants admin to a regular user and mirrors it to the profile', async () => {
    targetRoles = ['user'];
    const response = await call('grant');

    expect(response.status).toBe(200);
    expect(writes).toContainEqual({
      table: 'user_roles',
      op: 'insert',
      values: { user_id: 'target-1', role: 'admin' },
    });
    expect(writes).toContainEqual({ table: 'profiles', op: 'update', values: { role: 'admin' } });
  });

  it('revokes admin from an admin and mirrors user to the profile', async () => {
    targetRoles = ['user', 'admin'];
    const response = await call('revoke');

    expect(response.status).toBe(200);
    expect(writes).toContainEqual({ table: 'user_roles', op: 'delete' });
    expect(writes).toContainEqual({ table: 'profiles', op: 'update', values: { role: 'user' } });
  });
});

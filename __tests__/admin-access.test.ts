// @vitest-environment node
// Who may call each admin route. A new route under app/api/admin must be added
// to ROUTES below, or the last test fails.
import { readdirSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
vi.mock('@supabase/ssr', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createServerClient: () => createFakeClient('user') };
});
vi.mock('@/lib/supabase/admin', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createServiceRoleClient: () => createFakeClient('service') };
});

import * as message from '@/app/api/admin/contact-messages/[id]/route';
import * as messages from '@/app/api/admin/contact-messages/route';
import * as deleteReceipt from '@/app/api/admin/receipts/[receiptId]/delete/route';
import * as restoreReceipt from '@/app/api/admin/receipts/[receiptId]/restore/route';
import * as receipts from '@/app/api/admin/receipts/route';
import * as teamMember from '@/app/api/admin/team-members/[memberId]/route';
import * as teamAvatar from '@/app/api/admin/team-members/avatar/route';
import * as teamMembers from '@/app/api/admin/team-members/route';
import * as userPlan from '@/app/api/admin/users/[userId]/plan/route';
import * as userRole from '@/app/api/admin/users/[userId]/role/route';
import * as user from '@/app/api/admin/users/[userId]/route';
import * as users from '@/app/api/admin/users/route';
import { fake, resetFake } from './helpers/fake-supabase';

const ROUTES: Record<string, { route: object; allowed: 'admin' | 'owner' }> = {
  'contact-messages': { route: messages, allowed: 'admin' },
  'contact-messages/[id]': { route: message, allowed: 'admin' },
  receipts: { route: receipts, allowed: 'admin' },
  'receipts/[receiptId]/delete': { route: deleteReceipt, allowed: 'admin' },
  'receipts/[receiptId]/restore': { route: restoreReceipt, allowed: 'admin' },
  users: { route: users, allowed: 'admin' },
  'users/[userId]': { route: user, allowed: 'admin' },
  'users/[userId]/plan': { route: userPlan, allowed: 'owner' },
  'users/[userId]/role': { route: userRole, allowed: 'owner' },
  'team-members': { route: teamMembers, allowed: 'owner' },
  'team-members/[memberId]': { route: teamMember, allowed: 'owner' },
  'team-members/avatar': { route: teamAvatar, allowed: 'owner' },
};

type Handler = (request: NextRequest, context: unknown) => Promise<Response>;

/** Every handler of every route, such as ['GET', 'users', handler, 'admin']. */
const HANDLERS = Object.entries(ROUTES).flatMap(([path, { route, allowed }]) =>
  Object.entries(route)
    .filter(([name]) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(name))
    .map(([method, handler]) => [method, path, handler as Handler, allowed] as const)
);

function call(method: string, path: string, handler: Handler) {
  const target = 'target-1';
  return handler(
    new NextRequest(`https://app.example.com/api/admin/${path}`, {
      method,
      body: method === 'GET' ? undefined : JSON.stringify({ reason: 'x', status: 'resolved' }),
    }),
    {
      params: Promise.resolve({ id: target, receiptId: target, memberId: target, userId: target }),
    }
  );
}

function signInAs(role: string) {
  fake.user = { id: 'caller-1' };
  fake.tables.profiles = [{ id: 'caller-1', role, full_name: 'Caller' }];
}

function expectNothingChanged() {
  expect(fake.writes).toEqual([]);
  expect(fake.uploads).toEqual([]);
  expect(fake.metadata).toEqual({});
}

beforeEach(resetFake);

describe('admin route access', () => {
  it.each(HANDLERS)('%s %s refuses visitors', async (method, path, handler) => {
    expect((await call(method, path, handler)).status).toBe(401);
    expectNothingChanged();
  });

  it.each(HANDLERS)('%s %s refuses normal users', async (method, path, handler) => {
    signInAs('user');
    expect((await call(method, path, handler)).status).toBe(403);
    expectNothingChanged();
  });

  it.each(HANDLERS.filter(([, , , allowed]) => allowed === 'owner'))(
    '%s %s refuses admins',
    async (method, path, handler) => {
      signInAs('admin');
      expect((await call(method, path, handler)).status).toBe(403);
      expectNothingChanged();
    }
  );

  it.each(HANDLERS.filter(([, , , allowed]) => allowed === 'admin'))(
    '%s %s lets admins in',
    async (method, path, handler) => {
      signInAs('admin');
      expect([401, 403]).not.toContain((await call(method, path, handler)).status);
    }
  );

  it('covers every route under app/api/admin', () => {
    const paths = readdirSync('app/api/admin', { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'))
      .filter((file) => file.endsWith('/route.ts'))
      .map((file) => file.replace('/route.ts', ''));

    expect(Object.keys(ROUTES).sort()).toEqual(paths.sort());
  });
});

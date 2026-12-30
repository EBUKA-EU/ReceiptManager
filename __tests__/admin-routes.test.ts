// @vitest-environment node
// What the admin routes do once access is allowed. See admin-access.test.ts for
// who may call them.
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

import {
  GET as getMessage,
  PATCH as patchMessage,
} from '@/app/api/admin/contact-messages/[id]/route';
import { GET as listMessages } from '@/app/api/admin/contact-messages/route';
import { POST as deleteReceipt } from '@/app/api/admin/receipts/[receiptId]/delete/route';
import { POST as restoreReceipt } from '@/app/api/admin/receipts/[receiptId]/restore/route';
import { GET as listReceipts } from '@/app/api/admin/receipts/route';
import { PATCH as patchMember } from '@/app/api/admin/team-members/[memberId]/route';
import { POST as uploadAvatar } from '@/app/api/admin/team-members/avatar/route';
import { GET as listMembers, POST as createMember } from '@/app/api/admin/team-members/route';
import { PATCH as patchUser } from '@/app/api/admin/users/[userId]/route';
import { GET as listUsers } from '@/app/api/admin/users/route';
import { fake, resetFake } from './helpers/fake-supabase';

const request = (method: string, body?: unknown, query = '') =>
  new NextRequest(`https://app.example.com/api/admin${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T>(values: T) => ({ params: Promise.resolve(values) });
const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);
const auditLogs = () => fake.writes.filter(({ table }) => table === 'audit_logs');

function signInAs(id: 'admin-1' | 'owner-1') {
  fake.user = { id };
}

beforeEach(() => {
  resetFake();
  fake.tables.profiles = [
    { id: 'owner-1', role: 'owner', full_name: 'Olive Owner', created_at: '2026-01-01' },
    { id: 'admin-1', role: 'admin', full_name: 'Adam Admin', created_at: '2026-01-02' },
    { id: 'admin-2', role: 'admin', full_name: 'Ada Admin', created_at: '2026-01-03' },
    { id: 'user-1', role: 'user', full_name: 'Una User', created_at: '2026-01-04' },
  ];
  signInAs('admin-1');
});

describe('users', () => {
  it('shows admins only normal users, and owners everyone', async () => {
    expect(ids((await (await listUsers(request('GET'))).json()).data)).toEqual(['user-1']);

    signInAs('owner-1');
    expect((await (await listUsers(request('GET'))).json()).data).toHaveLength(4);
  });

  it.each(['admin-1', 'admin-2', 'owner-1'])('stops an admin renaming %s', async (userId) => {
    const response = await patchUser(request('PATCH', { full_name: 'New' }), params({ userId }));

    expect(response.status).toBe(403);
    expect(fake.writes).toEqual([]);
  });

  it('renames a user in both places and logs who did it', async () => {
    const response = await patchUser(
      request('PATCH', { full_name: '  New Name ' }),
      params({ userId: 'user-1' })
    );

    expect(response.status).toBe(200);
    expect((await response.json()).data.full_name).toBe('New Name');
    expect(fake.metadata).toEqual({ 'user-1': { full_name: 'New Name' } });
    expect(auditLogs()).toEqual([
      expect.objectContaining({
        client: 'service',
        values: expect.objectContaining({
          actor_user_id: 'admin-1',
          actor_role: 'admin',
          action: 'profile.update',
          target_id: 'user-1',
          target_name: 'Una User',
        }),
      }),
    ]);
  });

  it('cannot change a role through the rename route', async () => {
    const alone = await patchUser(
      request('PATCH', { role: 'owner' }),
      params({ userId: 'user-1' })
    );
    expect(alone.status).toBe(400);

    await patchUser(
      request('PATCH', { full_name: 'New', role: 'owner', plan_type: 'pro' }),
      params({ userId: 'user-1' })
    );
    expect(fake.writes[0]).toMatchObject({ table: 'profiles', values: { full_name: 'New' } });
    expect(Object.keys(fake.writes[0].values)).toEqual(['full_name']);
  });

  it('refuses an empty name and an unknown user', async () => {
    const empty = await patchUser(
      request('PATCH', { full_name: ' ' }),
      params({ userId: 'user-1' })
    );
    const unknown = await patchUser(
      request('PATCH', { full_name: 'New' }),
      params({ userId: 'x' })
    );

    expect([empty.status, unknown.status]).toEqual([400, 404]);
    expect(fake.writes).toEqual([]);
  });
});

describe('receipts', () => {
  beforeEach(() => {
    const receipt = { user_id: 'user-1', merchant_name: 'Shop' };
    fake.tables.receipts = [
      { ...receipt, id: 'live', created_at: '2026-02-02', deleted_at: null },
      { ...receipt, id: 'removed', created_at: '2026-02-01', deleted_at: '2026-02-03' },
      { ...receipt, id: 'orphan', user_id: 'gone', created_at: '2026-01-01', deleted_at: null },
    ];
  });

  it.each([
    ['', ['live', 'removed', 'orphan']],
    ['?status=active', ['live', 'orphan']],
    ['?status=deleted', ['removed']],
  ])('lists newest first with filter %j', async (query, expected) => {
    const { data } = await (await listReceipts(request('GET', undefined, query))).json();
    expect(ids(data)).toEqual(expected);
  });

  it('shows the name of each receipt owner', async () => {
    const { data } = await (await listReceipts(request('GET'))).json();
    expect(data.map((row: { owner_name: string }) => row.owner_name)).toEqual([
      'Una User',
      'Una User',
      'Unknown',
    ]);
  });

  it('removes a receipt with a reason, and logs it', async () => {
    const response = await deleteReceipt(
      request('POST', { reason: ' Duplicate ' }),
      params({ receiptId: 'live' })
    );

    expect(response.status).toBe(200);
    expect(fake.tables.receipts[0]).toMatchObject({
      deleted_at: expect.any(String),
      deleted_by: 'admin-1',
      delete_reason: 'Duplicate',
    });
    expect(auditLogs()[0].values).toMatchObject({
      actor_user_id: 'admin-1',
      action: 'receipt.soft_delete',
      target_id: 'user-1',
      reason: 'Duplicate',
    });
  });

  it.each([
    ['no reason', 'live', {}, 400],
    ['a blank reason', 'live', { reason: '  ' }, 400],
    ['a receipt already removed', 'removed', { reason: 'x' }, 409],
    ['an unknown receipt', 'missing', { reason: 'x' }, 404],
  ])('refuses to remove with %s', async (_label, receiptId, body, status) => {
    const response = await deleteReceipt(request('POST', body), params({ receiptId }));
    expect(response.status).toBe(status);
    expect(fake.writes).toEqual([]);
  });

  it('restores a removed receipt, and logs it', async () => {
    const response = await restoreReceipt(request('POST'), params({ receiptId: 'removed' }));

    expect(response.status).toBe(200);
    expect(fake.tables.receipts[1]).toMatchObject({
      deleted_at: null,
      deleted_by: null,
      delete_reason: null,
    });
    expect(auditLogs()[0].values).toMatchObject({ action: 'receipt.restore' });
  });

  it('only restores receipts that were removed', async () => {
    const live = await restoreReceipt(request('POST'), params({ receiptId: 'live' }));
    const missing = await restoreReceipt(request('POST'), params({ receiptId: 'missing' }));

    expect([live.status, missing.status]).toEqual([409, 404]);
    expect(fake.writes).toEqual([]);
  });

  it('does not log a change that failed', async () => {
    fake.failing.add('receipts.update');
    const removed = await deleteReceipt(
      request('POST', { reason: 'x' }),
      params({ receiptId: 'live' })
    );
    const restored = await restoreReceipt(request('POST'), params({ receiptId: 'removed' }));

    expect([removed.status, restored.status]).toEqual([500, 500]);
    expect(auditLogs()).toEqual([]);
  });
});

describe('contact messages', () => {
  beforeEach(() => {
    fake.tables.contact_messages = Array.from({ length: 21 }, (_, index) => ({
      id: `m${index + 1}`,
      status: 'new',
      read_at: index === 0 ? '2026-02-01' : null,
      created_at: `2026-01-${String(index + 1).padStart(2, '0')}`,
    }));
  });

  it.each([
    ['', 1, 20, 'm21'],
    ['?page=2', 2, 1, 'm1'],
    ['?page=-3', 1, 20, 'm21'],
    ['?page=abc', 1, 20, 'm21'],
  ])('lists page %j', async (query, page, length, first) => {
    const body = await (await listMessages(request('GET', undefined, query))).json();

    expect(body.data).toHaveLength(length);
    expect(body.data[0].id).toBe(first);
    expect(body.pagination).toMatchObject({ page, totalCount: 21, totalPages: 2, unreadCount: 20 });
  });

  it('marks a message as read the first time only', async () => {
    const first = await (await getMessage(request('GET'), params({ id: 'm2' }))).json();
    expect(first.data.read_at).toEqual(expect.any(String));
    expect(fake.writes).toHaveLength(1);

    const again = await (await getMessage(request('GET'), params({ id: 'm2' }))).json();
    expect(again.data.read_at).toBe(first.data.read_at);
    expect(fake.writes).toHaveLength(1);
  });

  it('changes the status and nothing else', async () => {
    const response = await patchMessage(
      request('PATCH', { status: 'resolved', message: 'changed' }),
      params({ id: 'm2' })
    );

    expect(response.status).toBe(200);
    expect(fake.writes[0].values).toEqual({ status: 'resolved' });
  });

  it('refuses an unknown status or message', async () => {
    const status = await patchMessage(request('PATCH', { status: 'gone' }), params({ id: 'm2' }));
    const patched = await patchMessage(request('PATCH', { status: 'new' }), params({ id: 'x' }));
    const opened = await getMessage(request('GET'), params({ id: 'x' }));

    expect([status.status, patched.status, opened.status]).toEqual([400, 404, 404]);
  });
});

describe('team members', () => {
  beforeEach(() => {
    signInAs('owner-1');
    fake.tables.team_members = [
      { id: 't2', display_name: 'Second', title: 'Developer', display_order: 2 },
      { id: 't1', display_name: 'First', title: 'Designer', display_order: 1 },
    ];
  });

  it('lists members in display order', async () => {
    expect(ids((await (await listMembers(request('GET'))).json()).data)).toEqual(['t1', 't2']);
  });

  it('creates a member with cleaned-up values', async () => {
    const response = await createMember(
      request('POST', {
        display_name: ' New ',
        title: 'Tester',
        display_order: -2.5,
        user_id: 'user-1',
      })
    );

    expect(response.status).toBe(201);
    expect(fake.writes[0].values).toEqual({
      display_name: 'New',
      title: 'Tester',
      bio: null,
      avatar_url: null,
      display_order: 0,
    });
  });

  it.each([{ title: 'Tester' }, { display_name: 'New' }, { display_name: ' ', title: 'Tester' }])(
    'needs a name and a title (%j)',
    async (body) => {
      expect((await createMember(request('POST', body))).status).toBe(400);
      expect(fake.writes).toEqual([]);
    }
  );

  it('updates only the fields that were sent', async () => {
    const response = await patchMember(
      request('PATCH', { title: 'Lead', is_active: false, id: 'other' }),
      params({ memberId: 't1' })
    );

    expect(response.status).toBe(200);
    expect(fake.writes[0].values).toEqual({ title: 'Lead', is_active: false });
  });

  it('refuses empty values, no fields and unknown members', async () => {
    const patch = async (memberId: string, body: unknown) =>
      (await patchMember(request('PATCH', body), params({ memberId }))).status;

    expect(await patch('t1', { display_name: '' })).toBe(400);
    expect(await patch('t1', { title: ' ' })).toBe(400);
    expect(await patch('t1', { other: 1 })).toBe(400);
    expect(await patch('missing', { title: 'Lead' })).toBe(404);
    expect(fake.writes).toEqual([]);
  });
});

describe('team member photos', () => {
  beforeEach(() => signInAs('owner-1'));

  const MEMBER_ID = '11111111-2222-3333-4444-555555555555';

  function upload(file?: File, memberId = MEMBER_ID) {
    const body = new FormData();
    if (file) body.append('avatar', file);
    body.append('memberId', memberId);
    return uploadAvatar(
      new NextRequest('https://app.example.com/api/admin/team-members/avatar', {
        method: 'POST',
        body,
      })
    );
  }

  it('stores an image under the member id', async () => {
    const response = await upload(new File(['x'], 'any.name', { type: 'image/png' }));

    expect(response.status).toBe(201);
    expect(fake.uploads).toEqual([`team-members/${MEMBER_ID}.png`]);
    expect((await response.json()).avatarUrl).toContain(`/${MEMBER_ID}.png?t=`);
  });

  it('uses a temporary name for a member who is not saved yet', async () => {
    expect((await upload(new File(['x'], 'a.png', { type: 'image/png' }), '')).status).toBe(201);
    expect(fake.uploads[0]).toMatch(/^team-members\/tmp-\d+\.png$/);
  });

  it.each(['../user-1/avatar', 't1', `${MEMBER_ID}/../x`])(
    'refuses a member id that is not an id (%j)',
    async (memberId) => {
      const response = await upload(new File(['x'], 'a.png', { type: 'image/png' }), memberId);
      expect(response.status).toBe(400);
      expect(fake.uploads).toEqual([]);
    }
  );

  it.each([
    ['no file', undefined, 400],
    [
      'an SVG, which can hold scripts',
      new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }),
      422,
    ],
    [
      'a file over 2 MB',
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' }),
      422,
    ],
  ])('refuses %s', async (_label, file, status) => {
    expect((await upload(file)).status).toBe(status);
    expect(fake.uploads).toEqual([]);
  });
});

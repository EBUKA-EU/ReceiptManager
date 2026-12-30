// @vitest-environment node
// When the database or storage fails, users get a plain message and the real
// error goes to the server log only.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
vi.mock('@supabase/ssr', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createServerClient: () => createFakeClient('user') };
});
vi.mock('@supabase/supabase-js', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createClient: () => createFakeClient('service') };
});
vi.mock('@/lib/supabase/admin', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createServiceRoleClient: () => createFakeClient('service') };
});
vi.mock('@/config/ai', () => ({ AI_RECEIPT_VALIDATION_ENABLED: false }));

import * as message from '@/app/api/admin/contact-messages/[id]/route';
import * as messages from '@/app/api/admin/contact-messages/route';
import * as removeReceipt from '@/app/api/admin/receipts/[receiptId]/delete/route';
import * as restoreReceipt from '@/app/api/admin/receipts/[receiptId]/restore/route';
import * as allReceipts from '@/app/api/admin/receipts/route';
import * as member from '@/app/api/admin/team-members/[memberId]/route';
import * as memberPhoto from '@/app/api/admin/team-members/avatar/route';
import * as members from '@/app/api/admin/team-members/route';
import * as role from '@/app/api/admin/users/[userId]/role/route';
import * as user from '@/app/api/admin/users/[userId]/route';
import * as users from '@/app/api/admin/users/route';
import * as entitlements from '@/app/api/billing/entitlements/route';
import * as contact from '@/app/api/contact/route';
import * as receipt from '@/app/api/receipts/[receiptId]/route';
import * as receipts from '@/app/api/receipts/route';
import { fake, INTERNAL_ERROR, resetFake } from './helpers/fake-supabase';

type Handler = (request: NextRequest, context: unknown) => Promise<Response>;

const png = (name: string) => new File(['x'], name, { type: 'image/png' });
function form(fields: Record<string, string | File>) {
  const data = new FormData();
  Object.entries(fields).forEach(([name, value]) => data.append(name, value));
  return data;
}
const newReceipt = () =>
  form({ merchant_name: 'Shop', amount: '1', category: 'Other', receipt_file: png('r.png') });
const newMessage = { name: 'Una User', email: 'una@example.test', message: 'Hello, please help.' };

const CASES: Array<[string, string, unknown, (() => FormData) | object | null]> = [
  ['list messages', 'contact_messages.select', messages.GET, null],
  ['open a message', 'contact_messages.select', message.GET, null],
  ['mark a message as read', 'contact_messages.update', message.GET, null],
  ['update a message', 'contact_messages.update', message.PATCH, { status: 'resolved' }],
  ['list all receipts', 'receipts.select', allReceipts.GET, null],
  ['find a receipt to remove', 'receipts.select', removeReceipt.POST, { reason: 'x' }],
  ['remove a receipt', 'receipts.update', removeReceipt.POST, { reason: 'x' }],
  ['find a receipt to restore', 'receipts.select', restoreReceipt.POST, {}],
  ['restore a receipt', 'receipts.update', restoreReceipt.POST, {}],
  ['upload a team photo', 'storage.upload', memberPhoto.POST, () => form({ avatar: png('a.png') })],
  ['list team members', 'team_members.select', members.GET, null],
  ['add a team member', 'team_members.insert', members.POST, { display_name: 'A', title: 'B' }],
  ['find a team member', 'team_members.select', member.PATCH, { title: 'B' }],
  ['update a team member', 'team_members.update', member.PATCH, { title: 'B' }],
  ['list users', 'profiles.select', users.GET, null],
  ['find a user', 'profiles.select', user.PATCH, { full_name: 'New' }],
  ['update a user', 'profiles.update', user.PATCH, { full_name: 'New' }],
  ['read roles', 'user_roles.select', role.POST, { action: 'grant', role: 'admin' }],
  ['grant a role', 'user_roles.insert', role.POST, { action: 'grant', role: 'admin' }],
  ['revoke a role', 'user_roles.delete', role.POST, { action: 'revoke', role: 'admin' }],
  ['show plan usage', 'receipt_uploads.select', entitlements.GET, null],
  ['send a contact message', 'contact_messages.insert', contact.POST, newMessage],
  ['list own receipts', 'receipts.select', receipts.GET, null],
  ['store a receipt file', 'storage.upload', receipts.POST, newReceipt],
  ['save a receipt', 'receipts.insert', receipts.POST, newReceipt],
  ['find a receipt to edit', 'receipts.select', receipt.PATCH, { merchant_name: 'New' }],
  ['store a replacement file', 'storage.upload', receipt.PATCH, newReceipt],
  ['save receipt changes', 'receipts.update', receipt.PATCH, { merchant_name: 'New' }],
  ['find a receipt to delete', 'receipts.select', receipt.DELETE, null],
  ['delete a receipt', 'receipts.delete', receipt.DELETE, null],
];

const params = Promise.resolve({ id: 'm1', receiptId: 'r1', memberId: 't1', userId: 'user-1' });

beforeEach(() => {
  resetFake();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // The role is on the sign-in too, so reading `profiles` can fail after it.
  fake.user = { id: 'owner-1', app_metadata: { role: 'owner' } };
  fake.tables = {
    profiles: [
      { id: 'owner-1', role: 'owner' },
      { id: 'user-1', role: 'user' },
    ],
    receipts: [{ id: 'r1', user_id: 'owner-1', deleted_at: null }],
    contact_messages: [{ id: 'm1', read_at: null }],
    team_members: [{ id: 't1' }],
    user_roles: [{ id: 1, user_id: 'user-1', role: 'user' }],
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a database or storage failure', () => {
  it.each(CASES)('is explained plainly when it stops: %s', async (name, failing, handler, body) => {
    if (name === 'restore a receipt') fake.tables.receipts[0].deleted_at = '2026-01-01';
    if (name === 'revoke a role') fake.tables.user_roles[0].role = 'admin';
    fake.failing.add(failing);

    const isForm = typeof body === 'function';
    const response = await (handler as Handler)(
      new NextRequest('https://app.example.com/api', {
        method: body ? 'POST' : 'GET',
        body: isForm ? (body() as FormData) : body ? JSON.stringify(body) : undefined,
      }),
      { params }
    );
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(text).not.toContain('internal_table');
    expect(JSON.parse(text).message).toMatch(/could not .+\. Please try again\.$/i);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), INTERNAL_ERROR);
  });
});

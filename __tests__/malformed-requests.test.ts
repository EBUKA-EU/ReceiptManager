// @vitest-environment node
// A badly formed request body must get a "bad request" answer, never a crash.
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
vi.mock('@/lib/ai/chat-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/chat-guard')>()),
  checkChatRateLimit: async () => ({ allowed: true }),
}));

import { PATCH as presetAvatar } from '@/app/api/account/avatar/route';
import { PATCH as messageStatus } from '@/app/api/admin/contact-messages/[id]/route';
import { POST as deleteReceipt } from '@/app/api/admin/receipts/[receiptId]/delete/route';
import { PATCH as updateMember } from '@/app/api/admin/team-members/[memberId]/route';
import { POST as createMember } from '@/app/api/admin/team-members/route';
import { POST as changePlan } from '@/app/api/admin/users/[userId]/plan/route';
import { POST as changeRole } from '@/app/api/admin/users/[userId]/role/route';
import { PATCH as renameUser } from '@/app/api/admin/users/[userId]/route';
import { POST as dashboardChat } from '@/app/api/ai/dashboard-assistant/route';
import { POST as visitorChat } from '@/app/api/ai/visitor-assistant/route';
import { POST as confirmPassword } from '@/app/api/auth/reauth/route';
import { PATCH as editReceipt } from '@/app/api/receipts/[receiptId]/route';
import { fake, resetFake } from './helpers/fake-supabase';

type Handler = (request: NextRequest, context: unknown) => Promise<Response>;

const HANDLERS = Object.entries({
  presetAvatar,
  messageStatus,
  deleteReceipt,
  updateMember,
  createMember,
  changePlan,
  changeRole,
  renameUser,
  dashboardChat,
  visitorChat,
  confirmPassword,
  editReceipt,
}) as Array<[string, Handler]>;

const params = Promise.resolve({ id: 'm1', receiptId: 'r1', memberId: 't1', userId: 'user-1' });

beforeEach(() => {
  resetFake();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  fake.user = { id: 'owner-1', email: 'owner@example.test' };
  fake.tables.profiles = [
    { id: 'owner-1', role: 'owner' },
    { id: 'user-1', role: 'user' },
  ];
  fake.tables.team_members = [{ id: 't1' }];
  fake.tables.receipts = [{ id: 'r1', user_id: 'owner-1' }];
});

describe.each(HANDLERS)('%s', (_name, handler) => {
  it.each(['{broken', '', 'null', '[]', '"text"'])('answers 400 to %j', async (body) => {
    const response = await handler(
      new NextRequest('https://app.example.com/api', { method: 'POST', body }),
      { params }
    );

    expect(response.status).toBe(400);
    expect(fake.writes).toEqual([]);
  });
});

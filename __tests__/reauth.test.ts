// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const USER_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_USER_ID = '99999999-2222-3333-4444-555555555555';
const SECRET = 'service-key';

const signInWithPassword = vi.fn();
const deleteUser = vi.fn();
let signedInUser: { id: string; email: string } | null;

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: signedInUser } }),
      signInWithPassword,
      signOut: async () => ({ error: null }),
    },
  }),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
      }),
    }),
    auth: { admin: { deleteUser } },
    storage: {
      from: () => ({
        list: async () => ({ data: [], error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  }),
}));

import { DELETE } from '@/app/api/account/delete/route';
import { POST } from '@/app/api/auth/reauth/route';
import { createReauthToken, isReauthTokenValid } from '@/lib/security/reauth';

function confirmPassword(body: unknown = { password: 'correct' }) {
  return POST(
    new NextRequest('https://app.example.com/api/auth/reauth', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );
}

function deleteAccount(cookie?: string) {
  const request = new NextRequest('https://app.example.com/api/account/delete', {
    method: 'DELETE',
  });
  if (cookie !== undefined) request.cookies.set('rm_recent_reauth_at', cookie);
  return DELETE(request);
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SECRET);
  vi.stubEnv('REAUTH_WINDOW_MINUTES', '');
  signedInUser = { id: USER_ID, email: 'a@example.test' };
  signInWithPassword.mockReset().mockResolvedValue({ error: null });
  deleteUser.mockReset().mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('confirming the password before deleting an account', () => {
  it('lets the account be deleted after the right password', async () => {
    const confirmed = await confirmPassword();
    const cookie = confirmed.cookies.get('rm_recent_reauth_at');

    expect(confirmed.status).toBe(200);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'lax', maxAge: 300 });
    expect((await deleteAccount(cookie?.value)).status).toBe(200);
    expect(deleteUser).toHaveBeenCalledWith(USER_ID);
  });

  it('sets no cookie after a wrong or missing password', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    const wrong = await confirmPassword({ password: 'wrong' });
    const missing = await confirmPassword({});

    expect([wrong.status, missing.status]).toEqual([401, 400]);
    expect(wrong.cookies.get('rm_recent_reauth_at')).toBeUndefined();
    expect(missing.cookies.get('rm_recent_reauth_at')).toBeUndefined();
  });

  it.each([
    ['no cookie', () => undefined],
    ['a made-up timestamp', () => String(Date.now())],
    ['a made-up timestamp in the future', () => String(Date.now() + 1e12)],
    ['a made-up signature', () => `${Date.now()}.${'A'.repeat(43)}`],
    ['a token signed with another key', () => createReauthToken(USER_ID, 'guess')],
    ["another user's token", () => createReauthToken(OTHER_USER_ID, SECRET)],
    ['an expired token', () => createReauthToken(USER_ID, SECRET, Date.now() - 301_000)],
  ])('refuses %s', async (_label, cookie) => {
    expect((await deleteAccount(cookie())).status).toBe(403);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('cannot confirm or delete when the server key is missing', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    expect((await confirmPassword()).status).toBe(500);
    expect((await deleteAccount(createReauthToken(USER_ID, ''))).status).toBe(500);
    expect(deleteUser).not.toHaveBeenCalled();
  });
});

describe('isReauthTokenValid', () => {
  const issuedAt = 1_800_000_000_000;
  const token = createReauthToken(USER_ID, SECRET, issuedAt);

  it('lasts for the configured window and no longer', () => {
    expect(isReauthTokenValid(token, USER_ID, SECRET, issuedAt + 300_000)).toBe(true);
    expect(isReauthTokenValid(token, USER_ID, SECRET, issuedAt + 300_001)).toBe(false);

    vi.stubEnv('REAUTH_WINDOW_MINUTES', '1');
    expect(isReauthTokenValid(token, USER_ID, SECRET, issuedAt + 60_001)).toBe(false);
  });

  it('refuses a real signature with a changed time', () => {
    const later = token.replace(String(issuedAt), String(issuedAt + 600_000));
    expect(isReauthTokenValid(later, USER_ID, SECRET, issuedAt + 600_000)).toBe(false);
  });

  it('refuses a time that has not happened yet', () => {
    expect(isReauthTokenValid(token, USER_ID, SECRET, issuedAt - 1)).toBe(false);
  });
});

// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const getUser = vi.fn();
const signOut = vi.fn();

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser, signOut } })),
}));

import { updateSession } from '@/lib/supabase/proxy';
import { POST as logout } from '@/app/api/auth/logout/route';

const NOW = new Date('2026-06-02T12:00:00Z').getTime();
const MINUTE = 60 * 1000;

function requestWithCookies(path: string, cookies: Record<string, string>, method = 'GET') {
  const cookieHeader = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
  return new NextRequest(new URL(path, 'https://app.example.com'), {
    method,
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
}

function signedInAt(ms: number) {
  getUser.mockResolvedValue({
    data: { user: { id: 'user-1', last_sign_in_at: new Date(ms).toISOString() } },
    error: null,
  });
}

describe('inactivity timeout in updateSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    getUser.mockReset();
    signOut.mockReset().mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores an activity cookie left over from before the latest sign-in', async () => {
    // Logged out yesterday, signed in again a moment ago.
    signedInAt(NOW - 5 * 1000);
    const request = requestWithCookies('/dashboard', {
      rm_last_activity_at: String(NOW - 24 * 60 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).not.toHaveBeenCalled();
    expect(response.headers.get('location')).toBeNull();
    expect(response.cookies.get('rm_last_activity_at')?.value).toBe(String(NOW));
  });

  it('times out when the session has been idle past the limit since sign-in', async () => {
    signedInAt(NOW - 60 * MINUTE);
    const request = requestWithCookies('/dashboard', {
      rm_last_activity_at: String(NOW - 20 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).toHaveBeenCalled();
    expect(response.headers.get('location')).toContain('/login?reason=inactive-timeout');
  });

  it('keeps an active session signed in', async () => {
    signedInAt(NOW - 60 * MINUTE);
    const request = requestWithCookies('/dashboard', {
      rm_last_activity_at: String(NOW - 2 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).not.toHaveBeenCalled();
    expect(response.headers.get('location')).toBeNull();
  });
});

describe('POST /api/auth/logout', () => {
  beforeEach(() => {
    signOut.mockReset().mockResolvedValue({ error: null });
  });

  it('signs out only the current device and clears the session cookies', async () => {
    const request = requestWithCookies(
      '/api/auth/logout',
      {
        rm_last_activity_at: String(NOW),
        rm_remember_choice: '1',
        rm_ephemeral_session: '1',
      },
      'POST'
    );

    const response = await logout(request);

    expect(response.status).toBe(200);
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    for (const name of ['rm_last_activity_at', 'rm_remember_choice', 'rm_ephemeral_session']) {
      const cookie = response.cookies.get(name);
      expect(cookie?.value).toBe('');
      expect(cookie?.maxAge).toBe(0);
    }
  });

  it('clears Supabase auth cookies when signOut fails', async () => {
    signOut.mockResolvedValue({ error: new Error('refresh token not found') });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const request = requestWithCookies(
      '/api/auth/logout',
      { 'sb-project-auth-token': 'stale', rm_last_activity_at: String(NOW) },
      'POST'
    );

    const response = await logout(request);

    expect(response.status).toBe(200);
    expect(response.cookies.get('sb-project-auth-token')?.maxAge).toBe(0);
    expect(response.cookies.get('rm_last_activity_at')?.maxAge).toBe(0);
  });
});

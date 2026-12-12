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
import { proxy } from '@/proxy';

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

  it('times out a sensitive page after 15 minutes, signing out only this device', async () => {
    signedInAt(NOW - 120 * MINUTE);
    const request = requestWithCookies('/dashboard/settings', {
      rm_last_activity_at: String(NOW - 20 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('reason')).toBe('inactive-timeout');
    expect(location.searchParams.get('next')).toBe('/dashboard/settings');
  });

  it('allows up to 60 minutes of inactivity on general pages', async () => {
    signedInAt(NOW - 120 * MINUTE);
    const request = requestWithCookies('/dashboard/receipts/new', {
      rm_last_activity_at: String(NOW - 20 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).not.toHaveBeenCalled();
    expect(response.headers.get('location')).toBeNull();
  });

  it('times out a general page after 60 minutes', async () => {
    signedInAt(NOW - 120 * MINUTE);
    const request = requestWithCookies('/dashboard/receipts', {
      rm_last_activity_at: String(NOW - 61 * MINUTE),
    });

    const response = await updateSession(request);

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(response.headers.get('location')).toContain('reason=inactive-timeout');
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

describe('API calls as activity', () => {
  const AUTH_COOKIE = { 'sb-project-auth-token': 'token' };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    getUser.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes the activity cookie for a signed-in, recently active user', async () => {
    const request = requestWithCookies('/api/ai/assistant', {
      ...AUTH_COOKIE,
      rm_last_activity_at: String(NOW - 10 * MINUTE),
    });

    const response = await proxy(request);

    expect(response.cookies.get('rm_last_activity_at')?.value).toBe(String(NOW));
    // The lightweight path must not hit Supabase on every API call.
    expect(getUser).not.toHaveBeenCalled();
  });

  it('does not revive a session idle longer than the sensitive window', async () => {
    const request = requestWithCookies('/api/receipts', {
      ...AUTH_COOKIE,
      rm_last_activity_at: String(NOW - 16 * MINUTE),
    });

    const response = await proxy(request);

    expect(response.cookies.get('rm_last_activity_at')).toBeUndefined();
  });

  it('does not set the activity cookie for signed-out requests', async () => {
    const request = requestWithCookies('/api/contact', {
      rm_last_activity_at: String(NOW - 1 * MINUTE),
    });

    const response = await proxy(request);

    expect(response.cookies.get('rm_last_activity_at')).toBeUndefined();
  });

  it('leaves the logout route to clear the activity cookie itself', async () => {
    const request = requestWithCookies(
      '/api/auth/logout',
      { ...AUTH_COOKIE, rm_last_activity_at: String(NOW - 1 * MINUTE) },
      'POST'
    );

    const response = await proxy(request);

    expect(response.cookies.get('rm_last_activity_at')).toBeUndefined();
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

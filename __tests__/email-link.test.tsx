// Follows an emailed link from sign-up to the login page. The Supabase library
// is real, so its cookies are too; only the network is faked.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://app.example.com';
const SESSION_COOKIE = 'sb-example-auth-token';
const VERIFIER_COOKIE = 'sb-example-auth-token-code-verifier';
const USER = { id: '11111111-2222-3333-4444-555555555555', email: 'a@example.test' };

const nav = vi.hoisted(() => ({ query: '' }));

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

vi.stubGlobal('fetch', async (input: string | URL | Request) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes('grant_type=password')) {
    return json({ code: 'email_not_confirmed', message: 'Email not confirmed' }, 400);
  }
  if (url.includes('grant_type=pkce')) {
    return json({
      access_token: 'access',
      refresh_token: 'refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user: USER,
    });
  }
  return json(USER);
});

import LoginPage from '@/app/(auth)/login/page';
import { GET } from '@/app/auth/callback/route';
import { isSupabaseSessionCookie } from '@/lib/supabase/auth-cookies';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

function browserCookies() {
  return document.cookie
    .split('; ')
    .filter(Boolean)
    .map((entry) => {
      const [name, ...value] = entry.split('=');
      return { name, value: decodeURIComponent(value.join('=')) };
    });
}

const cookieNames = () => browserCookies().map(({ name }) => name);

/** Opens the emailed link in this browser and returns the callback's response. */
function openLink(query: string) {
  const request = new NextRequest(`${ORIGIN}/auth/callback${query}`);
  browserCookies().forEach(({ name, value }) => request.cookies.set(name, value));
  return GET(request);
}

const destination = (response: Response) =>
  (response.headers.get('location') ?? '').replace(ORIGIN, '');

async function signUp() {
  const { error } = await createBrowserSupabaseClient().auth.signUp({
    email: USER.email,
    password: 'Password1!',
  });
  expect(error).toBeNull();
}

async function tryToLogIn() {
  render(<LoginPage />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: USER.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  await waitFor(() => expect(screen.getByText('Email not confirmed')).toBeInTheDocument());
}

beforeEach(() => {
  nav.query = '';
  cookieNames().forEach((name) => {
    document.cookie = `${name}=; path=/; max-age=0`;
  });
});

describe('opening an emailed link', () => {
  it('signs the user in, even after they tried to log in too early', async () => {
    await signUp();
    expect(cookieNames()).toContain(VERIFIER_COOKIE);

    await tryToLogIn();
    const response = await openLink('?code=abc');

    expect(destination(response)).toBe('/dashboard');
    expect(response.headers.get('set-cookie')).toContain(SESSION_COOKIE);
  });

  it('says the email is confirmed when the link is opened in another browser', async () => {
    expect(destination(await openLink('?code=abc'))).toBe('/login?reason=email-confirmed');
  });

  it.each(['?error=access_denied&error_code=otp_expired', ''])(
    'says so when the link no longer works (%j)',
    async (query) => {
      expect(destination(await openLink(query))).toBe('/login?reason=link-invalid');
    }
  );

  it.each(['?next=/reset-password&code=abc', '?next=/reset-password&error=access_denied'])(
    'leaves failed password resets to the reset page (%j)',
    async (query) => {
      expect(destination(await openLink(query))).toBe('/reset-password');
    }
  );
});

describe('login page', () => {
  it('still clears an old session', async () => {
    document.cookie = `${SESSION_COOKIE}.0=old; path=/`;
    await tryToLogIn();
    expect(cookieNames()).not.toContain(`${SESSION_COOKIE}.0`);
  });

  it.each([
    ['email-confirmed', /your email is confirmed/i],
    ['link-invalid', /expired or was already used/i],
  ])('explains reason=%s', (reason, message) => {
    nav.query = `reason=${reason}`;
    render(<LoginPage />);
    expect(screen.getByRole('status')).toHaveTextContent(message);
  });
});

describe('isSupabaseSessionCookie', () => {
  it.each([
    [SESSION_COOKIE, true],
    [`${SESSION_COOKIE}.1`, true],
    [VERIFIER_COOKIE, false],
    ['rm_remember_choice', false],
  ])('%s -> %s', (name, expected) => {
    expect(isSupabaseSessionCookie(name)).toBe(expected);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import {
  AUTH_CONNECTION_MESSAGE,
  AUTH_UNEXPECTED_MESSAGE,
  getAuthErrorMessage,
} from '@/lib/auth-error-message';

const auth = { signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn() };

vi.mock('@/lib/supabase/client', () => ({ createBrowserSupabaseClient: () => ({ auth }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import ForgotPasswordPage from '@/app/(auth)/forgot-password/page';
import LoginPage from '@/app/(auth)/login/page';

const offline = new AuthRetryableFetchError('Failed to fetch', 0);

beforeEach(() => {
  auth.signInWithPassword.mockReset();
  auth.resetPasswordForEmail.mockReset();
});

describe('getAuthErrorMessage', () => {
  it.each([
    ['no connection', offline, AUTH_CONNECTION_MESSAGE],
    [
      'a wrong Supabase address',
      new AuthApiError('Invalid path specified in request URL', 404, undefined),
      AUTH_UNEXPECTED_MESSAGE,
    ],
    [
      'a server error',
      new AuthApiError('Database error', 500, 'unexpected_failure'),
      AUTH_UNEXPECTED_MESSAGE,
    ],
    ['an unknown error', new TypeError('x is undefined'), AUTH_UNEXPECTED_MESSAGE],
    [
      'a wrong password',
      new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
      'Invalid login credentials',
    ],
  ])('explains %s', (_name, error, expected) => {
    expect(getAuthErrorMessage(error)).toBe(expected);
  });
});

describe('pages that cannot reach Supabase', () => {
  function submitLogin() {
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass' } });
    fireEvent.click(screen.getByText('Log in'));
  }

  it('login explains the problem and lets the user try again', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: offline });
    submitLogin();

    expect(await screen.findByText(AUTH_CONNECTION_MESSAGE)).toBeInTheDocument();
    expect(screen.getByText('Log in')).toBeEnabled();
  });

  it('login does not stay stuck when the call throws', async () => {
    auth.signInWithPassword.mockRejectedValue(new TypeError('boom'));
    submitLogin();

    expect(await screen.findByText(AUTH_UNEXPECTED_MESSAGE)).toBeInTheDocument();
    expect(screen.getByText('Log in')).toBeEnabled();
  });

  it('forgot password does not claim an email was sent', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: offline });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.co' } });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => expect(screen.getByText(AUTH_CONNECTION_MESSAGE)).toBeInTheDocument());
    expect(screen.queryByText(/receive a password reset link/)).toBeNull();
  });
});

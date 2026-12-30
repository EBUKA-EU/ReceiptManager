import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuthApiError } from '@supabase/supabase-js';

const signUp = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({ auth: { signUp } }),
}));

import SignupPage from '@/app/(auth)/signup/page';

// Role queries over this whole form are slow enough in jsdom to time out on a
// busy machine, so these tests look elements up by text or selector.
const getAlert = () => document.querySelector('[role="alert"]');

function submitForm() {
  render(<SignupPage />);
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill('Full name', 'Jane Doe');
  fill('Email address', 'jane@example.com');
  fill('Password', 'Str0ng!pass');
  fill('Confirm password', 'Str0ng!pass');
  fireEvent.click(screen.getByText('Create account'));
}

beforeEach(() => {
  signUp.mockReset();
});

describe('SignupPage', () => {
  it.each([
    ['a user without identities', { data: { user: { id: 'x', identities: [] } }, error: null }],
    [
      'the user_already_exists error',
      {
        data: { user: null },
        error: new AuthApiError('User already registered', 422, 'user_already_exists'),
      },
    ],
  ])('offers login and password reset when Supabase returns %s', async (_name, result) => {
    signUp.mockResolvedValue(result);
    submitForm();

    await screen.findByText(/An account with this email already exists\./);
    const alert = getAlert();
    expect(alert).not.toBeNull();
    expect(alert!.querySelector('a[href="/login"]')).not.toBeNull();
    expect(alert!.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(screen.queryByText(/Account created/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'other@example.com' },
    });
    expect(getAlert()).toBeNull();
  });

  it('asks a new user to check their email', async () => {
    signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [{ id: '1' }] } },
      error: null,
    });
    submitForm();

    expect(await screen.findByText(/Account created\. Check your email/)).toBeTruthy();
    expect(getAlert()).toBeNull();
  });

  it('still shows other signup errors', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: new AuthApiError('Too many emails', 429, 'over_email_send_rate_limit'),
    });
    submitForm();

    expect(await screen.findByText('Too many emails')).toBeTruthy();
  });
});

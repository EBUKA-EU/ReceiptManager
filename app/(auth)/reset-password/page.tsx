// Reset-password page — lets the user set a new password after clicking the
// email reset link.  The auth callback has already exchanged the recovery code
// for a valid session, so supabase.auth.updateUser() works immediately.

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getAuthErrorMessage } from '@/lib/auth-error-message';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path
          d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path
        d="M10.6 5.7A10.3 10.3 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16.4 16.4 0 01-4 4.8M6.7 8.3A16.6 16.6 0 002.5 12s3.5 6.5 9.5 6.5a10 10 0 004.2-.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.9 9.9A3 3 0 0012 15a3 3 0 002.1-.9" strokeLinecap="round" />
    </svg>
  );
}

export default function ResetPasswordPage() {
  const supabase = createBrowserSupabaseClient();
  const router = useRouter();

  const [formData, setFormData] = useState({ password: '', confirmPassword: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  // Check that the user arrived here via the recovery email link (i.e. has a
  // valid session established by the auth callback).
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(Boolean(data.session));
    });
  }, [supabase]);

  // Password strength rules — identical to the signup page.
  const passwordRequirements = [
    { label: 'At least 8 characters', isMet: formData.password.length >= 8 },
    { label: 'At least 1 uppercase letter', isMet: /[A-Z]/.test(formData.password) },
    { label: 'At least 1 lowercase letter', isMet: /[a-z]/.test(formData.password) },
    { label: 'At least 1 number', isMet: /[0-9]/.test(formData.password) },
    { label: 'At least 1 special character', isMet: /[^A-Za-z0-9\s]/.test(formData.password) },
  ];

  const isPasswordStrong = passwordRequirements.every((r) => r.isMet);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isPasswordStrong) {
      setErrorMessage('Password does not meet all security requirements.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    const { error } = await supabase.auth
      .updateUser({ password: formData.password })
      .catch((error: unknown) => ({ error }));

    setIsSubmitting(false);

    if (error) {
      setErrorMessage(getAuthErrorMessage(error));
      return;
    }

    setSuccessMessage('Your password has been reset successfully. Redirecting to login…');

    // Sign the user out so they log in with the new password.
    await supabase.auth.signOut();

    setTimeout(() => {
      router.push('/login');
    }, 2000);
  };

  // Still loading session state.
  if (hasSession === null) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <p className="text-sm text-muted-foreground">Verifying your reset link…</p>
      </div>
    );
  }

  // No valid session — the link expired or the user navigated here directly.
  if (!hasSession) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md text-center">
          <h1 className="text-3xl font-bold text-foreground">Link expired</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This password reset link has expired, was already used, or was opened in a different
            browser from the one you requested it in. Please request a new one.
          </p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <Link
              href="/forgot-password"
              className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Request new reset link
            </Link>
            <Link href="/login" className="text-sm font-medium text-primary hover:text-primary/90">
              Back to login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Set new password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter your new password below. Make sure it meets all the security requirements.
          </p>
        </div>

        {/* post: if JavaScript has not loaded, the browser must not put the password in the URL. */}
        <form method="post" onSubmit={handleSubmit} className="mt-8 space-y-6">
          {/* New Password */}
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-foreground">
              New password
            </label>
            <div className="relative mt-2">
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                autoComplete="new-password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:text-sm"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition-colors hover:text-foreground"
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
            <div className="mt-3 space-y-1 rounded-lg border border-border/70 bg-muted/30 p-3">
              {passwordRequirements.map((requirement) => (
                <p
                  key={requirement.label}
                  className={`text-xs ${requirement.isMet ? 'text-emerald-700' : 'text-muted-foreground'}`}
                >
                  {requirement.isMet ? '[OK]' : '[ ]'} {requirement.label}
                </p>
              ))}
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground">
              Confirm new password
            </label>
            <div className="relative mt-2">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                id="confirmPassword"
                name="confirmPassword"
                autoComplete="new-password"
                required
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:text-sm"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition-colors hover:text-foreground"
              >
                <EyeIcon open={showConfirmPassword} />
              </button>
            </div>
          </div>

          {/* Feedback */}
          {errorMessage && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorMessage}
            </p>
          )}
          {successMessage && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {successMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || Boolean(successMessage)}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Resetting password...' : 'Reset password'}
          </button>
        </form>
      </div>
    </div>
  );
}

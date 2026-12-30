// Login page wired to Supabase email/password authentication.

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { isSupabaseSessionCookie } from '@/lib/supabase/auth-cookies';
import { getAuthErrorMessage } from '@/lib/auth-error-message';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { getSafeRedirectPath } from '@/lib/security/safe-redirect';

function clearStaleSupabaseAuthCookies() {
  document.cookie.split(';').forEach((entry) => {
    const [rawName] = entry.split('=');
    const name = rawName?.trim();
    if (name && isSupabaseSessionCookie(name)) {
      document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
    }
  });
}

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Browser client is used here because this form signs in from a client component.
  const supabase = createBrowserSupabaseClient();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    clearStaleSupabaseAuthCookies();

    // Sign in with email/password and only proceed when auth succeeds.
    // A thrown error is treated like a returned one, so the button never stays stuck.
    const { error } = await supabase.auth
      .signInWithPassword({
        email: formData.email,
        password: formData.password,
      })
      .catch((error: unknown) => ({ error }));

    setIsSubmitting(false);

    if (error) {
      setErrorMessage(getAuthErrorMessage(error));
      return;
    }

    document.cookie = `rm_remember_choice=${rememberMe ? '1' : '0'}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    if (rememberMe) {
      document.cookie = 'rm_ephemeral_session=; path=/; max-age=0; samesite=lax';
    } else {
      // Session cookie: removed by browser when the browser session ends.
      document.cookie = 'rm_ephemeral_session=1; path=/; samesite=lax';
    }
    // rm_last_activity_at is httpOnly and owned by the proxy; it is not set here.

    // Return to the page that required login (validated as same-origin),
    // otherwise all users land on the same dashboard.
    router.push(getSafeRedirectPath(searchParams.get('next')));
    // Refresh so server components read the new authenticated session immediately.
    router.refresh();
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Welcome back</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Log in to your Receipt Manager account
          </p>
          {searchParams.get('reason') === 'session-ended' && (
            <p className="mt-2 text-sm text-amber-700">
              Your previous session ended because Remember me was not enabled.
            </p>
          )}
          {searchParams.get('reason') === 'inactive-timeout' && (
            <p className="mt-2 text-sm text-amber-700">
              Your session timed out due to inactivity. Please log in again.
            </p>
          )}
          {searchParams.get('reason') === 'email-confirmed' && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
            >
              Your email is confirmed. You can log in now.
            </p>
          )}
          {searchParams.get('reason') === 'link-invalid' && (
            <p role="status" className="mt-2 text-sm text-amber-700">
              That email link has expired or was already used. Try logging in. If your email is not
              confirmed yet, sign up again to get a new link.
            </p>
          )}
        </div>

        {/* post: if JavaScript has not loaded, the browser must not put the password in the URL. */}
        <form method="post" onSubmit={handleSubmit} className="mt-8 space-y-6">
          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-foreground">
              Email address
            </label>
            <input
              type="email"
              id="email"
              name="email"
              autoComplete="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="you@example.com"
            />
          </div>

          {/* Password */}
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-foreground">
              Password
            </label>
            <input
              type="password"
              id="password"
              name="password"
              autoComplete="current-password"
              required
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="••••••••"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            Remember me
          </label>

          <div className="flex items-center justify-between">
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-primary hover:text-primary/90"
            >
              Forgot password?
            </Link>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMessage}
            </p>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {isSubmitting ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link href="/signup" className="font-medium text-primary hover:text-primary/90">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}

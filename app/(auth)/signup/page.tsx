// Signup page wired to Supabase email/password registration.

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { isAuthError } from '@supabase/supabase-js';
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

export default function SignupPage() {
  const supabase = createBrowserSupabaseClient();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // List of password rules shown as a live checklist under the password field.
  // All rules must pass before the form can be submitted.
  const passwordRequirements = [
    {
      label: 'At least 8 characters',
      isMet: formData.password.length >= 8,
    },
    {
      label: 'At least 1 uppercase letter',
      isMet: /[A-Z]/.test(formData.password),
    },
    {
      label: 'At least 1 lowercase letter',
      isMet: /[a-z]/.test(formData.password),
    },
    {
      label: 'At least 1 number',
      isMet: /[0-9]/.test(formData.password),
    },
    {
      label: 'At least 1 special character',
      isMet: /[^A-Za-z0-9\s]/.test(formData.password),
    },
  ];

  const isPasswordStrong = passwordRequirements.every((item) => item.isMet);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setEmailTaken(false);

    if (!isPasswordStrong) {
      setErrorMessage('Password does not meet all security requirements.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    const { data, error } = await supabase.auth
      .signUp({
        email: formData.email,
        password: formData.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: formData.name,
          },
        },
      })
      .catch((error: unknown) => ({ data: null, error }));

    setIsSubmitting(false);

    // For an email that already has a confirmed account, Supabase reports success
    // but sends no email and returns a user with no identities. With email
    // confirmation turned off it returns the user_already_exists error instead.
    if (
      (isAuthError(error) && error.code === 'user_already_exists') ||
      data?.user?.identities?.length === 0
    ) {
      setEmailTaken(true);
      return;
    }

    if (error) {
      setErrorMessage(getAuthErrorMessage(error));
      return;
    }

    setSuccessMessage('Account created. Check your email to verify your account before login.');
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Create your account</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Get started with Receipt Manager today
          </p>
        </div>

        {/* post: if JavaScript has not loaded, the browser must not put the password in the URL. */}
        <form method="post" onSubmit={handleSubmit} className="mt-8 space-y-6">
          {/* Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-foreground">
              Full name
            </label>
            <input
              type="text"
              id="name"
              name="name"
              autoComplete="name"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="Jane Doe"
            />
          </div>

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
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                setEmailTaken(false);
              }}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="you@example.com"
            />
          </div>

          {/* Password */}
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-foreground">
              Password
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
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
              Confirm password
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
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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

          {/* Submit */}
          {errorMessage && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorMessage}
            </p>
          )}
          {emailTaken && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              An account with this email already exists.{' '}
              <Link href="/login" className="font-medium underline">
                Log in
              </Link>{' '}
              or{' '}
              <Link href="/forgot-password" className="font-medium underline">
                reset your password
              </Link>
              .
            </p>
          )}
          {successMessage && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {successMessage}
            </p>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-primary hover:text-primary/90">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}

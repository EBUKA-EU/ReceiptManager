// Signup page wired to Supabase email/password registration.

'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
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
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  // Invite flow state — only active when a ?invite=<token> query param is present.
  // When active, name and email fields are read-only and pre-filled from the invite.
  const [isInviteFlow, setIsInviteFlow] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(Boolean(inviteToken));
  const [inviteError, setInviteError] = useState<string | null>(null);

  // If an invite token is present, fetch the invitation details to pre-fill
  // the name and email fields and switch the form into invite mode.
  useEffect(() => {
    if (!inviteToken) return;

    async function loadInvite() {
      setInviteLoading(true);
      setInviteError(null);

      try {
        const res = await fetch(
          `/api/admin/invite/lookup?token=${encodeURIComponent(inviteToken!)}`
        );
        const data = (await res.json()) as {
          full_name?: string;
          email?: string;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          setInviteError(data.message ?? 'Invalid or expired invitation.');
          return;
        }

        setFormData((prev) => ({
          ...prev,
          name: data.full_name ?? '',
          email: data.email ?? '',
        }));
        setIsInviteFlow(true);
      } catch {
        setInviteError('Failed to load invitation details.');
      } finally {
        setInviteLoading(false);
      }
    }

    void loadInvite();
  }, [inviteToken]);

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

    if (!isPasswordStrong) {
      setErrorMessage('Password does not meet all security requirements.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    const { error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: formData.name,
        },
      },
    });

    setIsSubmitting(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage(
      isInviteFlow
        ? 'Account created! Check your email to verify your account, then log in to access the Admin Dashboard.'
        : 'Account created. Check your email to verify your account before login.'
    );
  };

  if (inviteLoading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <p className="text-muted-foreground">Loading invitation details...</p>
      </div>
    );
  }

  if (inviteError) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md text-center">
          <h1 className="text-2xl font-bold text-foreground">Invalid Invitation</h1>
          <p className="mt-2 text-sm text-muted-foreground">{inviteError}</p>
          <Link
            href="/signup"
            className="mt-4 inline-block text-sm font-medium text-primary hover:text-primary/90"
          >
            Sign up without an invitation
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">
            {isInviteFlow ? 'Complete your admin account' : 'Create your account'}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {isInviteFlow
              ? 'You have been invited as an admin. Set your password to continue.'
              : 'Get started with Receipt Manager today'}
          </p>
          {isInviteFlow && (
            <span className="mt-2 inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              Admin Invitation
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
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
              readOnly={isInviteFlow}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className={`mt-2 block w-full rounded-lg border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${
                isInviteFlow ? 'cursor-not-allowed bg-muted' : 'bg-background'
              }`}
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
              readOnly={isInviteFlow}
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className={`mt-2 block w-full rounded-lg border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${
                isInviteFlow ? 'cursor-not-allowed bg-muted' : 'bg-background'
              }`}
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
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
                className="block w-full rounded-lg border border-border bg-background px-4 py-3 pr-12 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
            {isSubmitting
              ? 'Creating account...'
              : isInviteFlow
                ? 'Create admin account'
                : 'Create account'}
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

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type CriticalAccountActionsProps = {
  userEmail: string;
};

export default function CriticalAccountActions({ userEmail }: CriticalAccountActionsProps) {
  const router = useRouter();

  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleDeleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!password) {
      setErrorMessage('Please enter your password to continue.');
      return;
    }

    const confirmed = window.confirm(
      'This will permanently delete your account and associated data. This action cannot be undone. Continue?'
    );

    if (!confirmed) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const reauthResponse = await fetch('/api/auth/reauth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      const reauthPayload = (await reauthResponse.json()) as { message?: string; error?: string };

      if (!reauthResponse.ok) {
        setErrorMessage(reauthPayload.message ?? reauthPayload.error ?? 'Reauthentication failed.');
        return;
      }

      const deleteResponse = await fetch('/api/account/delete', {
        method: 'DELETE',
      });

      const deletePayload = (await deleteResponse.json()) as { message?: string; error?: string };

      if (!deleteResponse.ok) {
        setErrorMessage(
          deletePayload.message ??
            deletePayload.error ??
            'Account deletion failed. Please try again.'
        );
        return;
      }

      setSuccessMessage(deletePayload.message ?? 'Account deleted successfully.');
      setPassword('');

      router.push('/signup');
      router.refresh();
    } catch {
      setErrorMessage('Network error while processing request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mt-8 rounded-xl border border-red-200 bg-red-50/40 p-6">
      <h2 className="text-xl font-semibold text-foreground">Critical Account Actions</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        For security, you must reauthenticate with your password before deleting your account.
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Signed in as: {userEmail}</p>

      {/* post: if JavaScript has not loaded, the browser must not put the password in the URL. */}
      <form method="post" onSubmit={handleDeleteAccount} className="mt-4 space-y-4">
        <div>
          <label htmlFor="reauth-password" className="block text-sm font-medium text-foreground">
            Confirm password
          </label>
          <input
            id="reauth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="Enter your current password"
          />
        </div>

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
          className="rounded-lg bg-red-600 px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Processing...' : 'Delete account'}
        </button>
      </form>
    </section>
  );
}

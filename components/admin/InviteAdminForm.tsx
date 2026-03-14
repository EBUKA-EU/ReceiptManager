'use client';

import { useState } from 'react';

/** Shape of the data returned by the API on a successful invite. */
interface InviteSuccess {
  message: string;
  temporaryPassword: string;
  email: string;
}

export default function InviteAdminForm() {
  // Form field values
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // Submission and UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState<InviteSuccess | null>(null); // null = form visible
  const [copied, setCopied] = useState(false); // clipboard feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Submits the invite form to POST /api/admin/invite.
   * On success, hides the form and shows the generated temporary password
   * so the owner can copy and share it with the new admin.
   */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setSuccess(null);
    setCopied(false);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/admin/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName.trim(), email: email.trim().toLowerCase() }),
      });

      const data = (await res.json()) as {
        message?: string;
        error?: string;
        temporaryPassword?: string;
      };

      if (!res.ok) {
        throw new Error(data.message ?? data.error ?? 'Failed to create invitation.');
      }

      setSuccess({
        message: data.message ?? 'Admin account created.',
        temporaryPassword: data.temporaryPassword ?? '',
        email: email.trim().toLowerCase(),
      });
      setFullName('');
      setEmail('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create invitation.');
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Copies the temporary password to the clipboard and shows a brief
   * "Copied!" confirmation that resets after 2.5 seconds.
   */
  async function copyPassword(password: string) {
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-4">
      {/* Success panel — shown after a successful invite; replaces the form */}
      {success && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-700">
          <p className="font-medium">{success.message}</p>
          <p className="mt-2 text-green-600">
            Supabase has sent an invite email to <strong>{success.email}</strong>. You must also
            share the temporary password below with them directly (email, Slack, Teams, etc.).
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-md border border-green-500/40 bg-green-500/5 px-3 py-2">
            <span className="flex-1 font-mono text-base tracking-wider text-green-800">
              {success.temporaryPassword}
            </span>
            <button
              type="button"
              onClick={() => copyPassword(success.temporaryPassword)}
              className="shrink-0 rounded-md bg-green-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-green-700"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 text-xs text-green-500">
            This password will not be shown again. Copy it now.
          </p>
          <button type="button" className="mt-2 text-xs underline" onClick={() => setSuccess(null)}>
            Invite another admin
          </button>
        </div>
      )}
      {/* Inline error banner — shown when the API returns an error */}
      {errorMessage && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {errorMessage}
          <button type="button" className="ml-2 underline" onClick={() => setErrorMessage(null)}>
            Dismiss
          </button>
        </div>
      )}
      {/* Invite form — hidden once an invite has been successfully created */}
      {!success && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-foreground">
              Full Name
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground placeholder-muted-foreground"
                placeholder="e.g. Jane Smith"
              />
            </label>
            <label className="block text-sm font-medium text-foreground">
              Email Address
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground placeholder-muted-foreground"
                placeholder="e.g. jane@example.com"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={isSubmitting || !fullName.trim() || !email.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {isSubmitting ? 'Creating Invitation…' : 'Invite as Admin'}
          </button>
        </form>
      )}
    </div>
  );
}

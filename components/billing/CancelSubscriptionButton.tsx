'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

type Props = {
  disabled?: boolean;
  currentPeriodEndLabel?: string | null;
};

export default function CancelSubscriptionButton({
  disabled = false,
  currentPeriodEndLabel,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    const confirmed = window.confirm(
      currentPeriodEndLabel
        ? `Cancel at period end? Your premium access will remain active until ${currentPeriodEndLabel}.`
        : 'Cancel at period end? Your premium access will remain active until the current billing period ends.'
    );

    if (!confirmed) return;

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch('/api/stripe/cancel', {
        method: 'POST',
      });
      const payload = (await response.json()) as { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(payload.message ?? payload.error ?? 'Cancellation failed.');
      }

      setMessage(payload.message ?? 'Cancellation scheduled.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleCancel}
        disabled={disabled || loading}
        className="rounded-lg border border-destructive/25 px-4 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? 'Scheduling cancellation…' : 'Cancel subscription'}
      </button>

      {message && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Props = {
  messageId: string;
  currentStatus: 'new' | 'resolved';
};

export default function ContactMessageActions({ messageId, currentStatus }: Props) {
  const [status, setStatus] = useState(currentStatus);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleToggleStatus() {
    const newStatus = status === 'new' ? 'resolved' : 'new';
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/contact-messages/${messageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) {
        let message = 'Failed to update status.';
        try {
          const payload = (await res.json()) as { error?: string; message?: string };
          message = payload.error ?? payload.message ?? message;
        } catch {
          // Non-JSON body — keep fallback.
        }
        throw new Error(message);
      }

      setStatus(newStatus);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <button
        onClick={handleToggleStatus}
        disabled={loading}
        className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
          status === 'new'
            ? 'bg-green-600 text-white hover:bg-green-700'
            : 'border border-border bg-muted text-muted-foreground hover:bg-muted/80'
        }`}
      >
        {loading ? 'Updating…' : status === 'new' ? 'Mark as Resolved' : 'Mark as New'}
      </button>
    </div>
  );
}

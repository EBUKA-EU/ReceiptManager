'use client';

import { useState } from 'react';

export type ModerationReceipt = {
  id: string;
  user_id: string;
  owner_name: string;
  merchant_name: string;
  amount: number;
  currency: string;
  category: string | null;
  purchased_at: string;
  created_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  delete_reason: string | null;
};

type Props = {
  initialReceipts: ModerationReceipt[];
};

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(amount);
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ReceiptModerationList({ initialReceipts }: Props) {
  const [receipts, setReceipts] = useState(initialReceipts);
  const [filter, setFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Soft-delete modal state
  const [deleteTarget, setDeleteTarget] = useState<ModerationReceipt | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const filteredReceipts = receipts.filter((r) => {
    if (filter === 'active') return !r.deleted_at;
    if (filter === 'deleted') return !!r.deleted_at;
    return true;
  });

  async function handleSoftDelete() {
    if (!deleteTarget || !deleteReason.trim()) return;

    setActionLoading(deleteTarget.id);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/receipts/${deleteTarget.id}/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to delete receipt.');
      }

      // Update local state
      setReceipts((prev) =>
        prev.map((r) =>
          r.id === deleteTarget.id
            ? {
                ...r,
                deleted_at: new Date().toISOString(),
                delete_reason: deleteReason.trim(),
              }
            : r
        )
      );

      setDeleteTarget(null);
      setDeleteReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete receipt.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRestore(receiptId: string) {
    setActionLoading(receiptId);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/receipts/${receiptId}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to restore receipt.');
      }

      // Update local state
      setReceipts((prev) =>
        prev.map((r) =>
          r.id === receiptId ? { ...r, deleted_at: null, deleted_by: null, delete_reason: null } : r
        )
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to restore receipt.');
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div>
      {/* Filter tabs */}
      <div className="flex gap-2">
        {(['all', 'active', 'deleted'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === f
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
            {f === 'all' && ` (${receipts.length})`}
            {f === 'active' && ` (${receipts.filter((r) => !r.deleted_at).length})`}
            {f === 'deleted' && ` (${receipts.filter((r) => !!r.deleted_at).length})`}
          </button>
        ))}
      </div>

      {/* Error display */}
      {actionError && (
        <div className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Receipts table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="pb-3 font-medium text-muted-foreground">Merchant</th>
              <th className="pb-3 font-medium text-muted-foreground">Owner</th>
              <th className="pb-3 font-medium text-muted-foreground">Amount</th>
              <th className="pb-3 font-medium text-muted-foreground">Category</th>
              <th className="pb-3 font-medium text-muted-foreground">Date</th>
              <th className="pb-3 font-medium text-muted-foreground">Status</th>
              <th className="pb-3 font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredReceipts.length > 0 ? (
              filteredReceipts.map((receipt) => (
                <tr
                  key={receipt.id}
                  className={`border-b border-border last:border-0 ${receipt.deleted_at ? 'opacity-60' : ''}`}
                >
                  <td className="py-3 text-foreground">{receipt.merchant_name}</td>
                  <td className="py-3 text-muted-foreground">{receipt.owner_name}</td>
                  <td className="py-3 text-foreground">
                    {formatAmount(receipt.amount, receipt.currency)}
                  </td>
                  <td className="py-3 text-muted-foreground">{receipt.category ?? '—'}</td>
                  <td className="py-3 text-muted-foreground">{formatDate(receipt.purchased_at)}</td>
                  <td className="py-3">
                    {receipt.deleted_at ? (
                      <span
                        className="rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                        title={receipt.delete_reason ?? undefined}
                      >
                        Deleted
                      </span>
                    ) : (
                      <span className="rounded-full bg-green-500/10 px-2 py-1 text-xs font-medium text-green-600">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    {receipt.deleted_at ? (
                      <button
                        onClick={() => handleRestore(receipt.id)}
                        disabled={actionLoading === receipt.id}
                        className="rounded-lg bg-green-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
                      >
                        {actionLoading === receipt.id ? 'Restoring…' : 'Restore'}
                      </button>
                    ) : (
                      <button
                        onClick={() => setDeleteTarget(receipt)}
                        disabled={actionLoading === receipt.id}
                        className="rounded-lg bg-destructive px-3 py-1 text-xs font-medium text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-4 text-muted-foreground" colSpan={7}>
                  No receipts match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Delete reason modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">Soft-Delete Receipt</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              You are about to soft-delete the receipt from{' '}
              <strong>{deleteTarget.merchant_name}</strong> owned by{' '}
              <strong>{deleteTarget.owner_name}</strong>.
            </p>
            <label className="mt-4 block text-sm font-medium text-foreground">
              Reason (required)
              <textarea
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground placeholder-muted-foreground"
                placeholder="Enter the reason for deletion…"
                rows={3}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteReason('');
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={handleSoftDelete}
                disabled={!deleteReason.trim() || actionLoading === deleteTarget.id}
                className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:opacity-50"
              >
                {actionLoading === deleteTarget.id ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

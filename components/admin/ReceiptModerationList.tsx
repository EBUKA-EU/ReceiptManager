'use client';

import { useState } from 'react';
import { CalendarDays, RefreshCw, ReceiptText, Tag, Trash2, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/currency';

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
  showLocalFilters?: boolean;
};

function getStatusClasses(deletedAt: string | null) {
  return deletedAt
    ? 'border-destructive/20 bg-destructive/10 text-destructive'
    : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700';
}

function formatAmount(amount: number, currency: string) {
  return formatMoney(amount, currency);
}

// Purchase dates are stored as midnight UTC, so show them in UTC. In local time
// they would appear a day early in Canada.
function formatPurchasedDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export default function ReceiptModerationList({ initialReceipts, showLocalFilters = true }: Props) {
  const [receipts, setReceipts] = useState(initialReceipts);
  const [filter, setFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Soft-delete modal state
  const [deleteTarget, setDeleteTarget] = useState<ModerationReceipt | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const filteredReceipts = showLocalFilters
    ? receipts.filter((r) => {
        if (filter === 'active') return !r.deleted_at;
        if (filter === 'deleted') return !!r.deleted_at;
        return true;
      })
    : receipts;
  const activeCount = receipts.filter((r) => !r.deleted_at).length;
  const deletedCount = receipts.filter((r) => !!r.deleted_at).length;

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
    <div className="space-y-5">
      {showLocalFilters && (
        <>
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            {(['all', 'active', 'deleted'] as const).map((f) => (
              <Button
                key={f}
                variant={filter === f ? 'default' : 'outline'}
                onClick={() => setFilter(f)}
                className="rounded-full"
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
                {f === 'all' && ` (${receipts.length})`}
                {f === 'active' && ` (${activeCount})`}
                {f === 'deleted' && ` (${deletedCount})`}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                <ReceiptText className="h-3.5 w-3.5 text-primary" />
                Total in Queue
              </div>
              <p className="mt-3 text-2xl font-semibold text-foreground">{receipts.length}</p>
            </div>
            <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                <RefreshCw className="h-3.5 w-3.5 text-primary" />
                Active Receipts
              </div>
              <p className="mt-3 text-2xl font-semibold text-foreground">{activeCount}</p>
            </div>
            <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                <Trash2 className="h-3.5 w-3.5 text-primary" />
                Soft Deleted
              </div>
              <p className="mt-3 text-2xl font-semibold text-foreground">{deletedCount}</p>
            </div>
          </div>
        </>
      )}

      {/* Error display */}
      {actionError && (
        <div className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-border bg-background/95 p-3 shadow-sm sm:p-4">
        <div className="hidden grid-cols-[minmax(0,1.8fr)_minmax(0,1.4fr)_auto_auto_auto_minmax(160px,auto)] items-center gap-4 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground md:grid">
          <span>Receipt</span>
          <span>Owner</span>
          <span>Amount</span>
          <span>Category</span>
          <span>Status</span>
          <span className="text-right">Actions</span>
        </div>

        <div className="mt-3 space-y-3">
          {filteredReceipts.length > 0 ? (
            filteredReceipts.map((receipt) => (
              <article
                key={receipt.id}
                className={cn(
                  'rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 shadow-sm',
                  'md:grid md:grid-cols-[minmax(0,1.8fr)_minmax(0,1.4fr)_auto_auto_auto_minmax(160px,auto)] md:items-center md:gap-4 md:px-5 md:py-4',
                  receipt.deleted_at && 'opacity-75'
                )}
              >
                <div className="min-w-0">
                  <p className="text-base font-semibold text-foreground">{receipt.merchant_name}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4" />
                      Purchased {formatPurchasedDate(receipt.purchased_at)}
                    </span>
                    {receipt.deleted_at && receipt.delete_reason ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Trash2 className="h-4 w-4" />
                        {receipt.delete_reason}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 md:mt-0">
                  <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <UserRound className="h-4 w-4" />
                    <span>{receipt.owner_name}</span>
                  </div>
                </div>

                <div className="mt-4 text-base font-semibold text-foreground md:mt-0">
                  {formatAmount(receipt.amount, receipt.currency)}
                </div>

                <div className="mt-3 md:mt-0">
                  <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <Tag className="h-4 w-4" />
                    <span>{receipt.category ?? '—'}</span>
                  </div>
                </div>

                <div className="mt-3 md:mt-0">
                  <Badge
                    variant="outline"
                    className={cn('border capitalize', getStatusClasses(receipt.deleted_at))}
                  >
                    {receipt.deleted_at ? 'Deleted' : 'Active'}
                  </Badge>
                </div>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row md:mt-0 md:justify-end">
                  {receipt.deleted_at ? (
                    <Button
                      onClick={() => handleRestore(receipt.id)}
                      disabled={actionLoading === receipt.id}
                      className="w-full sm:w-auto"
                    >
                      {actionLoading === receipt.id ? 'Restoring…' : 'Restore'}
                    </Button>
                  ) : (
                    <Button
                      variant="destructive"
                      onClick={() => setDeleteTarget(receipt)}
                      disabled={actionLoading === receipt.id}
                      className="w-full sm:w-auto"
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center text-sm text-muted-foreground">
              No receipts match the current filter.
            </div>
          )}
        </div>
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
              <Button
                variant="ghost"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteReason('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleSoftDelete}
                disabled={!deleteReason.trim() || actionLoading === deleteTarget.id}
              >
                {actionLoading === deleteTarget.id ? 'Deleting…' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

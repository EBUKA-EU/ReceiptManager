'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, Eye, PencilLine, ReceiptText, Tag, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/currency';

export type ReceiptListItem = {
  id: string;
  merchant_name: string;
  amount: number;
  category: string | null;
  purchased_at: string;
  currency: string;
};

type ReceiptListProps = {
  initialReceipts: ReceiptListItem[];
  showHeader?: boolean;
  embedded?: boolean;
  /** Called after a receipt is deleted, so a parent holding the list can drop it too. */
  onReceiptDeleted?: (receiptId: string) => void;
};

function formatAmount(amount: number, currency: string) {
  // Display amounts consistently using currency formatting.
  return formatMoney(amount, currency);
}

function formatPurchasedAt(value: string) {
  // Convert stored timestamp into a date-only display using UTC to avoid timezone day shifts.
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(
    parsed.getUTCDate()
  ).padStart(2, '0')}`;
}

export default function ReceiptList({
  initialReceipts,
  showHeader = true,
  embedded = false,
  onReceiptDeleted,
}: ReceiptListProps) {
  // Local list state enables immediate UI updates (optimistic delete).
  const [receipts, setReceipts] = useState(initialReceipts);

  useEffect(() => {
    setReceipts(initialReceipts);
  }, [initialReceipts]);

  // Tracks which receipt is currently targeted by the confirmation modal.
  const [receiptToDelete, setReceiptToDelete] = useState<ReceiptListItem | null>(null);

  // Tracks request state and which row is actively deleting.
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeDeleteId, setActiveDeleteId] = useState<string | null>(null);

  // Shows action-level errors (delete failures) inline in the section.
  const [actionError, setActionError] = useState<string | null>(null);

  // Used for conditional empty-state vs. list rendering.
  const hasReceipts = receipts.length > 0;

  async function handleDeleteConfirmed() {
    // Safety guard for modal state edge cases.
    if (!receiptToDelete) return;

    // Capture deletion target and current state for rollback on failure.
    const deletingId = receiptToDelete.id;
    const previousReceipts = receipts;

    // Enter delete/loading state and clear previous errors.
    setIsDeleting(true);
    setActiveDeleteId(deletingId);
    setActionError(null);

    // Optimistic UI update for snappy feedback.
    setReceipts((prev) => prev.filter((receipt) => receipt.id !== deletingId));

    try {
      // Request server-side delete for the selected receipt.
      const response = await fetch(`/api/receipts/${deletingId}`, {
        method: 'DELETE',
      });

      // Convert non-2xx API responses into thrown errors for a single catch path.
      if (!response.ok) {
        const payload = (await response.json()) as { message?: string; error?: string };
        throw new Error(payload.message ?? payload.error ?? 'Failed to delete receipt.');
      }

      // Close modal after successful deletion.
      setReceiptToDelete(null);
      onReceiptDeleted?.(deletingId);
    } catch (error) {
      // Roll back optimistic change and surface failure reason.
      setReceipts(previousReceipts);
      setActionError(error instanceof Error ? error.message : 'Failed to delete receipt.');
    } finally {
      // Reset deleting UI state regardless of outcome.
      setIsDeleting(false);
      setActiveDeleteId(null);
    }
  }

  return (
    // Receipt management section containing summary, list, and actions.
    <section
      className={cn(
        embedded
          ? 'mt-0'
          : 'mt-6 rounded-3xl border border-border bg-background p-5 shadow-sm sm:p-6'
      )}
    >
      {showHeader && (
        <div className="text-center sm:text-left">
          <h2 className="text-xl font-semibold text-foreground">Your Receipts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review, edit, and remove receipts from your account.
          </p>
        </div>
      )}

      {/* Inline action error banner for delete failures. */}
      {actionError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {/* Empty state appears when the user has no receipts yet. */}
      {!hasReceipts ? (
        <div
          className={cn(
            'rounded-3xl border border-dashed border-border bg-muted/30 px-6 py-12 text-center shadow-sm',
            showHeader ? 'mt-6' : ''
          )}
        >
          <h3 className="text-lg font-semibold text-foreground">No receipts yet</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Click Add receipt to upload your first receipt and start tracking expenses.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop/tablet table layout. */}
          <div
            className={cn(
              'hidden overflow-x-auto rounded-3xl border border-border bg-background shadow-sm md:block',
              showHeader ? 'mt-6' : ''
            )}
          >
            <table className="min-w-full divide-y divide-border">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-3">Merchant</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Amount</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {/* Render one row per receipt with edit/delete actions. */}
                {receipts.map((receipt) => {
                  const isRowDeleting = isDeleting && activeDeleteId === receipt.id;

                  return (
                    <tr key={receipt.id} className="text-foreground">
                      <td className="px-3 py-4 font-medium">{receipt.merchant_name}</td>
                      <td className="px-3 py-4 text-muted-foreground">
                        {formatPurchasedAt(receipt.purchased_at)}
                      </td>
                      <td className="px-3 py-4 text-muted-foreground">
                        {receipt.category ?? 'Uncategorized'}
                      </td>
                      <td className="px-3 py-4 font-medium">
                        {formatAmount(receipt.amount, receipt.currency)}
                      </td>
                      <td className="px-3 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {/* Details action routes to receipt detail page. */}
                          <Link
                            href={`/dashboard/receipts/${receipt.id}`}
                            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            View details
                          </Link>
                          {/* Edit action routes to the receipt edit page. */}
                          <Link
                            href={`/dashboard/receipts/${receipt.id}/edit`}
                            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            Edit
                          </Link>
                          {/* Delete action opens confirmation modal. */}
                          <button
                            type="button"
                            onClick={() => setReceiptToDelete(receipt)}
                            disabled={isRowDeleting}
                            className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isRowDeleting ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card layout for better small-screen readability. */}
          <div className={cn('space-y-4 md:hidden', showHeader ? 'mt-6' : '')}>
            {receipts.map((receipt) => {
              const isRowDeleting = isDeleting && activeDeleteId === receipt.id;
              const categoryLabel = receipt.category ?? 'Uncategorized';

              return (
                <article
                  key={receipt.id}
                  className="relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-background via-background to-primary/5 p-5 text-center shadow-sm"
                >
                  <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

                  <div className="flex flex-col items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                      <ReceiptText className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-lg font-semibold text-foreground">
                        {receipt.merchant_name}
                      </p>
                      <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                        {formatAmount(receipt.amount, receipt.currency)}
                      </p>
                    </div>

                    <div className="flex flex-wrap justify-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/80 px-3 py-1 text-muted-foreground">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatPurchasedAt(receipt.purchased_at)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/80 px-3 py-1 text-muted-foreground">
                        <Tag className="h-3.5 w-3.5" />
                        {categoryLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <Link
                      href={`/dashboard/receipts/${receipt.id}`}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background/85 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <Eye className="h-4 w-4" />
                      View
                    </Link>
                    <Link
                      href={`/dashboard/receipts/${receipt.id}/edit`}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background/85 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <PencilLine className="h-4 w-4" />
                      Edit
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => setReceiptToDelete(receipt)}
                    disabled={isRowDeleting}
                    className="mt-2 inline-flex items-center justify-center self-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" />
                    {isRowDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Confirmation modal shown only when a receipt is selected for deletion. */}
      {receiptToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-receipt-title"
            className="w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-xl"
          >
            <h3 id="delete-receipt-title" className="text-lg font-semibold text-foreground">
              Delete receipt?
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This action cannot be undone. The receipt for {receiptToDelete.merchant_name} will be
              permanently removed. If your plan has a monthly upload limit, it still counts towards
              it. To fix a wrong file, edit the receipt instead.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptToDelete(null)}
                disabled={isDeleting}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                disabled={isDeleting}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? 'Deleting...' : 'Confirm delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { RECEIPT_CATEGORIES } from '@/lib/receipts/categories';

const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
const ACCEPTED_FILES = 'image/jpeg, image/png, application/pdf';
const MAX_FILE_SIZE_MB = 5;

type EditableReceipt = {
  id: string;
  merchant_name: string;
  amount: number;
  category: string | null;
  notes: string | null;
  purchased_at: string;
  receipt_image_url: string | null;
};

type UpdateReceiptResponse = {
  data?: {
    id: string;
  };
  message?: string;
  error?: string;
};

type ReceiptEditFormProps = {
  receipt: EditableReceipt;
};

function toDateInputValue(isoLike: string) {
  // Convert API date values into YYYY-MM-DD for <input type="date">, using UTC to avoid timezone shifts.
  const date = new Date(isoLike);

  if (Number.isNaN(date.getTime())) return '';

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

export default function ReceiptEditForm({ receipt }: ReceiptEditFormProps) {
  // Router is used for refresh and navigation after save/cancel actions.
  const router = useRouter();

  // Local form state starts from the server-provided receipt.
  const [merchantName, setMerchantName] = useState(receipt.merchant_name);
  const [amount, setAmount] = useState(String(receipt.amount));
  const [category, setCategory] = useState(receipt.category ?? '');
  const [purchasedAt, setPurchasedAt] = useState(toDateInputValue(receipt.purchased_at));
  const [notes, setNotes] = useState(receipt.notes ?? '');
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [replacementPreview, setReplacementPreview] = useState<string | null>(null);
  const [replacementFileError, setReplacementFileError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  previewRef.current = replacementPreview;

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const clearReplacementFile = () => {
    setReplacementFile(null);
    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    setReplacementPreview(null);
    setReplacementFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReplacementFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];

    if (!selected) {
      clearReplacementFile();
      return;
    }

    if (!ACCEPTED_MIME_TYPES.includes(selected.type as (typeof ACCEPTED_MIME_TYPES)[number])) {
      setReplacementFile(null);
      if (replacementPreview) URL.revokeObjectURL(replacementPreview);
      setReplacementPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setReplacementFileError('Replacement file must be JPG, PNG, or PDF.');
      return;
    }

    if (selected.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setReplacementFile(null);
      if (replacementPreview) URL.revokeObjectURL(replacementPreview);
      setReplacementPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setReplacementFileError(`Replacement file must be smaller than ${MAX_FILE_SIZE_MB}MB.`);
      return;
    }

    setReplacementFileError(null);
    setReplacementFile(selected);

    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    if (selected.type.startsWith('image/')) {
      setReplacementPreview(URL.createObjectURL(selected));
    } else {
      setReplacementPreview(null);
    }
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Stop the browser default submit so React can handle async save.
    event.preventDefault();

    // Reset transient UI state for a fresh submission cycle.
    setIsSubmitting(true);
    setError(null);
    setReplacementFileError(null);
    setSuccessMessage(null);

    try {
      // Build multipart payload so metadata and optional replacement file can be sent together.
      const payload = new FormData();
      payload.append('merchant_name', merchantName.trim());
      payload.append('amount', String(Number(amount)));
      payload.append('category', category.trim());
      payload.append('purchased_at', purchasedAt);
      payload.append('notes', notes.trim());
      if (replacementFile) payload.append('receipt_file', replacementFile);

      // Persist changes to the item route for this receipt.
      const response = await fetch(`/api/receipts/${receipt.id}`, {
        method: 'PATCH',
        body: payload,
      });

      // Parse response payload for either success or error messaging.
      const body = (await response.json()) as UpdateReceiptResponse;

      // Show server-provided error and abort success flow.
      if (!response.ok) {
        setError(body.message ?? body.error ?? 'Failed to update receipt.');
        return;
      }

      // Confirm success, with a stronger message when the receipt file was replaced.
      const successText = replacementFile
        ? 'Receipt updated and document replaced successfully.'
        : (body.message ?? 'Receipt updated successfully.');
      setSuccessMessage(successText);
      router.refresh();
      setTimeout(() => {
        router.push('/dashboard/receipts');
      }, 400);
    } catch {
      // Handle network/runtime failure separately from API validation errors.
      setError('Network error while updating receipt.');
    } finally {
      // Always re-enable form controls at the end of the request.
      setIsSubmitting(false);
    }
  }

  return (
    // Two-column responsive form for editing receipt details.
    <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
      {/* Error state shown when request validation/network fails. */}
      {error && (
        <div
          role="alert"
          className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Success state shown after a successful update response. */}
      {successMessage && (
        <div
          role="status"
          className="md:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {successMessage}
        </div>
      )}

      {/* Merchant field block. */}
      <div>
        <label className="block text-sm font-medium text-foreground" htmlFor="merchant_name">
          Merchant name
        </label>
        <input
          id="merchant_name"
          value={merchantName}
          onChange={(event) => setMerchantName(event.target.value)}
          required
          disabled={isSubmitting}
          className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {/* Amount field block. */}
      <div>
        <label className="block text-sm font-medium text-foreground" htmlFor="amount">
          Amount
        </label>
        <input
          id="amount"
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
          disabled={isSubmitting}
          className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {/* Category selector block. */}
      <div>
        <label className="block text-sm font-medium text-foreground" htmlFor="category">
          Category
        </label>
        <select
          id="category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          required
          disabled={isSubmitting}
          className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="" disabled>
            Select a category
          </option>
          {RECEIPT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Purchase date field block. */}
      <div>
        <label className="block text-sm font-medium text-foreground" htmlFor="purchased_at">
          Purchase date
        </label>
        <input
          id="purchased_at"
          type="date"
          value={purchasedAt}
          onChange={(event) => setPurchasedAt(event.target.value)}
          required
          disabled={isSubmitting}
          className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {/* Notes textarea block. */}
      <div className="md:col-span-2">
        <label className="block text-sm font-medium text-foreground" htmlFor="notes">
          Notes
        </label>
        <textarea
          id="notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          disabled={isSubmitting}
          className="mt-2 min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="Optional details"
        />
      </div>

      {/* Replacement file block. */}
      <div className="md:col-span-2">
        <label className="block text-sm font-medium text-foreground" htmlFor="receipt_file">
          Replace receipt file <span className="text-muted-foreground">(optional)</span>
        </label>
        <p className="mt-1 text-xs text-muted-foreground">
          Upload a new file to replace the current document. The old file will be deleted after
          save.
        </p>

        {receipt.receipt_image_url && !replacementFile && (
          <p className="mt-2 text-xs text-muted-foreground">Current file is attached.</p>
        )}

        <input
          ref={fileInputRef}
          id="receipt_file"
          type="file"
          accept={ACCEPTED_FILES}
          onChange={handleReplacementFileChange}
          disabled={isSubmitting}
          className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          aria-label="Replace receipt image or PDF"
          aria-invalid={replacementFileError ? true : undefined}
          aria-describedby={replacementFileError ? 'receipt_file-error' : undefined}
        />

        {replacementFileError && (
          <p id="receipt_file-error" role="alert" className="mt-1 text-sm text-red-600">
            {replacementFileError}
          </p>
        )}

        {replacementFile && (
          <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-xs font-medium text-foreground">
              New file selected: {replacementFile.name}
            </p>
            {replacementPreview && (
              <Image
                src={replacementPreview}
                alt="Replacement receipt preview"
                width={600}
                height={400}
                unoptimized
                className="mt-2 max-h-36 w-auto rounded border border-border object-contain"
              />
            )}
            <button
              type="button"
              onClick={clearReplacementFile}
              disabled={isSubmitting}
              className="mt-2 text-xs font-medium text-red-700 transition-colors hover:text-red-800 disabled:opacity-60"
            >
              Remove replacement file
            </button>
          </div>
        )}
      </div>

      {/* Submit and cancel actions. */}
      <div className="md:col-span-2 flex items-center gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>

        <button
          type="button"
          onClick={() => router.push('/dashboard/receipts')}
          disabled={isSubmitting}
          className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

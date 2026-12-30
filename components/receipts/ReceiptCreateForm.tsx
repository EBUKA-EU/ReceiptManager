'use client';

import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import ReceiptFilePicker from '@/components/receipts/ReceiptFilePicker';
import ReceiptReview from '@/components/receipts/ReceiptReview';
import { useReceiptOcr } from '@/hooks/use-receipt-ocr';
import { useUploadCooldown } from '@/hooks/use-upload-cooldown';
import { RECEIPT_CATEGORIES } from '@/lib/receipts/categories';

const acceptedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'] as const;
const MAX_FILE_SIZE_MB = 5;

function getLocalDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getSafeInternalPath(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  // Only allow same-origin relative paths like "/upgrade"; reject protocol-relative or absolute URLs.
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  return path;
}

type CreateReceiptResponse = {
  data?: {
    id: string;
    merchant_name: string;
    amount: number;
    receipt_image_url: string | null;
  };
  message?: string;
  upgrade_url?: string;
  /** True when the receipt was saved without the AI check because AWS was unavailable. */
  ai_check_skipped?: boolean;
  /** Milliseconds before the next receipt creation is allowed (included in 201 response). */
  cooldown_ms?: number;
  /** Milliseconds to wait before the next receipt creation is allowed (HTTP 429). */
  retry_after_ms?: number;
};

/** The fields that can show an error, by element id and in page order. */
const FIELD_ORDER = [
  'receipt_file',
  'merchant_name',
  'amount',
  'category',
  'purchased_at',
] as const;

type FieldErrors = Partial<Record<(typeof FIELD_ORDER)[number], string>>;

export default function ReceiptCreateForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [merchantName, setMerchantName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [purchasedAt, setPurchasedAt] = useState(getLocalDateString);
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [upgradeUrl, setUpgradeUrl] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'preview'>('form');
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const [dateWarning, setDateWarning] = useState<string | null>(null);
  const { secondsLeft: rateLimitSecondsLeft, startCooldown } = useUploadCooldown();

  // The date starts as today, so "empty" cannot tell whether the user picked
  // it. Track edits instead, so a scanned date replaces only the default.
  const purchasedAtEditedRef = useRef(false);

  // The form as it was before a file was chosen, to go back to when that file
  // is removed or replaced. Null while no file is chosen.
  const detailsBeforeFileRef = useRef<{
    merchantName: string;
    amount: string;
    category: string;
    purchasedAt: string;
    notes: string;
    purchasedAtEdited: boolean;
  } | null>(null);

  const filePreviewRef = useRef<string | null>(null);
  filePreviewRef.current = filePreview;

  const {
    isProcessing: isScanning,
    progress: ocrProgress,
    ocrError,
    extractedData: ocrResult,
    processFile: runOcr,
    resetOcr,
  } = useReceiptOcr();

  // Auto-fill empty form fields when an OCR result arrives
  useEffect(() => {
    if (!ocrResult) return;
    let filled = 0;
    if (ocrResult.merchantName && !merchantName.trim()) {
      setMerchantName(ocrResult.merchantName);
      filled++;
    }
    if (ocrResult.amount && !amount.trim()) {
      setAmount(ocrResult.amount);
      filled++;
    }
    if (ocrResult.date && !purchasedAtEditedRef.current) {
      setPurchasedAt(ocrResult.date);
      filled++;
    }
    // A wrong date is easy to miss because the field is never empty, so say so.
    if (!purchasedAtEditedRef.current) {
      if (!ocrResult.date) {
        setDateWarning('We could not read the date on this receipt. Please check it.');
      } else if (ocrResult.isDateUncertain) {
        setDateWarning(
          'The day and month on this receipt could be swapped. Please check the date.'
        );
      }
    }
    if (ocrResult.category && !category) {
      setCategory(ocrResult.category);
      filled++;
    }
    setOcrMessage(
      filled > 0
        ? `OCR complete — ${filled} field${filled > 1 ? 's' : ''} auto-filled. Please verify before continuing.`
        : 'OCR complete — no fields could be auto-filled. Please fill them in manually.'
    );
    // Only trigger when ocrResult reference changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ocrResult]);

  useEffect(() => {
    return () => {
      if (filePreviewRef.current) URL.revokeObjectURL(filePreviewRef.current);
    };
  }, []);

  const resetForm = () => {
    setMerchantName('');
    setAmount('');
    setCategory('');
    setPurchasedAt(getLocalDateString());
    purchasedAtEditedRef.current = false;
    detailsBeforeFileRef.current = null;
    setNotes('');
    setFile(null);
    if (filePreview) URL.revokeObjectURL(filePreview);
    setFilePreview(null);
    setFieldErrors({});
    setSubmitError(null);
    setUpgradeUrl(null);
    setSuccessMessage(null);
    setStep('form');
    setOcrMessage(null);
    setDateWarning(null);
    resetOcr();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  /** Drops the current file and everything that was filled in or shown for it. */
  const clearFile = () => {
    const before = detailsBeforeFileRef.current;
    if (before) {
      setMerchantName(before.merchantName);
      setAmount(before.amount);
      setCategory(before.category);
      setPurchasedAt(before.purchasedAt);
      setNotes(before.notes);
      purchasedAtEditedRef.current = before.purchasedAtEdited;
      detailsBeforeFileRef.current = null;
    }

    setFile(null);
    if (filePreview) URL.revokeObjectURL(filePreview);
    setFilePreview(null);
    setFieldErrors({});
    setSubmitError(null);
    setUpgradeUrl(null);
    setOcrMessage(null);
    setDateWarning(null);
    resetOcr();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    // The file window was closed without choosing anything: keep what is there.
    if (!selected) return;

    // Details typed before any file was chosen are kept; the rest belong to the
    // previous receipt, and would stop the scan from filling in the new one.
    const details = detailsBeforeFileRef.current ?? {
      merchantName,
      amount,
      category,
      purchasedAt,
      notes,
      purchasedAtEdited: purchasedAtEditedRef.current,
    };
    clearFile();

    if (!acceptedMimeTypes.includes(selected.type as (typeof acceptedMimeTypes)[number])) {
      setFieldErrors({ receipt_file: 'Only JPG, PNG, or PDF files are allowed.' });
      return;
    }

    if (selected.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setFieldErrors({ receipt_file: `File must be smaller than ${MAX_FILE_SIZE_MB}MB.` });
      return;
    }

    detailsBeforeFileRef.current = details;
    setFile(selected);
    // Create a preview URL for both image and PDF files so preview step can render the file.
    setFilePreview(URL.createObjectURL(selected));
    // Kick off OCR immediately — works for both images and PDFs.
    runOcr(selected);
  };

  // A message about the last attempt does not belong on the form.
  const handleBackToEdit = () => {
    setSubmitError(null);
    setUpgradeUrl(null);
    setStep('form');
  };

  const validate = (): boolean => {
    const errors: FieldErrors = {};

    if (!merchantName.trim()) {
      errors.merchant_name = 'Merchant name is required.';
    }

    const parsedAmount = Number(amount);
    if (!amount.trim()) {
      errors.amount = 'Amount is required.';
    } else if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      errors.amount = 'Amount must be a non-negative number.';
    }

    if (!category) {
      errors.category = 'Please select a category.';
    }

    if (!purchasedAt) {
      errors.purchased_at = 'Purchase date is required.';
    }

    if (!file) {
      errors.receipt_file = 'Receipt file is required.';
    }

    if (file && !acceptedMimeTypes.includes(file.type as (typeof acceptedMimeTypes)[number])) {
      errors.receipt_file = 'Only JPG, PNG, or PDF files are allowed.';
    }

    setFieldErrors(errors);

    // Move to the first field with a problem, in the order they appear.
    const firstField = FIELD_ORDER.find((field) => errors[field]);
    if (firstField) document.getElementById(firstField)?.focus();
    return !firstField;
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRateLimited) return;
    setFieldErrors({});
    setSubmitError(null);
    setUpgradeUrl(null);
    setSuccessMessage(null);
    if (!validate()) return;
    setStep('preview');
  };

  const handleConfirmCreate = async () => {
    if (!file) {
      setSubmitError('Please upload a receipt file before creating.');
      setStep('form');
      return;
    }

    setSubmitError(null);
    setUpgradeUrl(null);
    setIsSubmitting(true);

    const formData = new FormData();
    formData.append('merchant_name', merchantName.trim());
    formData.append('amount', amount.trim());
    formData.append('category', category);
    formData.append('purchased_at', purchasedAt);
    if (notes.trim()) formData.append('notes', notes.trim());
    formData.append('receipt_file', file);

    try {
      const response = await fetch('/api/receipts', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as CreateReceiptResponse & {
        error?: string;
        code?: string;
      };

      if (!response.ok) {
        if (response.status === 429 && typeof payload.retry_after_ms === 'number') {
          startCooldown(payload.retry_after_ms);
        }
        setSubmitError(payload.message ?? payload.error ?? 'Failed to create receipt.');
        const safeUpgradeUrl = getSafeInternalPath((payload as any).upgrade_url);
        setUpgradeUrl(safeUpgradeUrl);
        return;
      }

      // Start the per-plan cooldown using the window returned by the server.
      const cooldownMs = payload.cooldown_ms ?? 120_000;
      const cooldownMinutes = Math.ceil(cooldownMs / 60_000);

      // resetForm clears successMessage, so set it after to ensure it persists.
      resetForm();
      const uncheckedNote = payload.ai_check_skipped
        ? ' We could not check it automatically right now, so it is saved as not yet checked.'
        : '';
      setSuccessMessage(
        `Receipt created successfully!${uncheckedNote} You can add another receipt in ${cooldownMinutes} minute${
          cooldownMinutes !== 1 ? 's' : ''
        }.`
      );
      startCooldown(cooldownMs);
      router.refresh();
    } catch {
      setSubmitError('Network error while creating receipt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBase =
    'mt-2 block w-full rounded-lg border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-60';
  const inputError = 'border-red-500 focus:border-red-500 focus:ring-red-500';
  const inputNormal = 'border-border focus:border-primary focus:ring-primary';

  const isRateLimited = rateLimitSecondsLeft > 0;

  return (
    <section className="mt-8 rounded-xl border border-border bg-background p-6">
      <p className="text-center text-sm text-muted-foreground sm:text-left">
        Upload JPG, PNG, or PDF receipts. Files are stored in your private storage.
      </p>

      {submitError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <p>{submitError}</p>
          {upgradeUrl && (
            <Link
              href={upgradeUrl}
              className="mt-3 inline-flex rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
              Upgrade Plan
            </Link>
          )}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          <p>{successMessage}</p>
          {isRateLimited && (
            <p className="mt-1 font-medium tabular-nums">
              Ready in: {Math.floor(rateLimitSecondsLeft / 60)}m{' '}
              {String(rateLimitSecondsLeft % 60).padStart(2, '0')}s
            </p>
          )}
        </div>
      )}

      {step === 'form' ? (
        <form onSubmit={handleContinue} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <p className="md:col-span-2 text-xs text-muted-foreground">
            Required fields are marked with{' '}
            <span aria-hidden="true" className="text-red-500">
              *
            </span>
          </p>
          <ReceiptFilePicker
            inputRef={fileInputRef}
            file={file}
            previewUrl={filePreview}
            error={fieldErrors.receipt_file}
            disabled={isSubmitting}
            maxSizeMb={MAX_FILE_SIZE_MB}
            scan={{
              isScanning,
              progress: ocrProgress,
              message: ocrMessage,
              error: ocrError,
            }}
            onChange={handleFileChange}
            onRemove={clearFile}
          />

          <div className="md:col-span-1">
            <label className="block text-sm font-medium text-foreground" htmlFor="merchant_name">
              Merchant name{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <input
              id="merchant_name"
              aria-invalid={fieldErrors.merchant_name ? true : undefined}
              aria-describedby={fieldErrors.merchant_name ? 'merchant_name-error' : undefined}
              required
              value={merchantName}
              onChange={(e) => {
                setMerchantName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, merchant_name: undefined }));
              }}
              className={`${inputBase} ${fieldErrors.merchant_name ? inputError : inputNormal}`}
              placeholder="e.g. Costco, Starbucks"
              disabled={isSubmitting}
            />
            {fieldErrors.merchant_name && (
              <p id="merchant_name-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.merchant_name}
              </p>
            )}
          </div>

          <div className="md:col-span-1">
            <label className="block text-sm font-medium text-foreground" htmlFor="amount">
              Amount (CAD){' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <input
              id="amount"
              aria-invalid={fieldErrors.amount ? true : undefined}
              aria-describedby={fieldErrors.amount ? 'amount-error' : undefined}
              type="number"
              min="0"
              step="0.01"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setFieldErrors((prev) => ({ ...prev, amount: undefined }));
              }}
              className={`${inputBase} ${fieldErrors.amount ? inputError : inputNormal}`}
              placeholder="24.95"
              disabled={isSubmitting}
            />
            {fieldErrors.amount && (
              <p id="amount-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.amount}
              </p>
            )}
          </div>

          <div className="md:col-span-1">
            <label className="block text-sm font-medium text-foreground" htmlFor="category">
              Category{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <select
              id="category"
              aria-invalid={fieldErrors.category ? true : undefined}
              aria-describedby={fieldErrors.category ? 'category-error' : undefined}
              required
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setFieldErrors((prev) => ({ ...prev, category: undefined }));
              }}
              className={`${inputBase} ${fieldErrors.category ? inputError : inputNormal}`}
              disabled={isSubmitting}
            >
              <option value="">Select a category</option>
              {RECEIPT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {fieldErrors.category && (
              <p id="category-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.category}
              </p>
            )}
          </div>

          <div className="md:col-span-1">
            <label className="block text-sm font-medium text-foreground" htmlFor="purchased_at">
              Purchase date{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <input
              id="purchased_at"
              aria-invalid={fieldErrors.purchased_at ? true : undefined}
              aria-describedby={
                fieldErrors.purchased_at
                  ? 'purchased_at-error'
                  : dateWarning
                    ? 'purchased_at-warning'
                    : undefined
              }
              type="date"
              required
              value={purchasedAt}
              onChange={(e) => {
                purchasedAtEditedRef.current = true;
                setPurchasedAt(e.target.value);
                setDateWarning(null);
                setFieldErrors((prev) => ({ ...prev, purchased_at: undefined }));
              }}
              className={`${inputBase} ${fieldErrors.purchased_at ? inputError : inputNormal}`}
              disabled={isSubmitting}
            />
            {fieldErrors.purchased_at && (
              <p id="purchased_at-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.purchased_at}
              </p>
            )}
            {dateWarning && !fieldErrors.purchased_at && (
              <p id="purchased_at-warning" role="status" className="mt-1 text-sm text-amber-600">
                {dateWarning}
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-foreground" htmlFor="notes">
              Notes <span className="text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputBase} ${inputNormal} min-h-24`}
              placeholder="Optional details"
              disabled={isSubmitting}
            />
          </div>

          <div className="md:col-span-2 flex justify-center">
            <button
              type="submit"
              disabled={isSubmitting || isRateLimited}
              className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRateLimited
                ? `Continue — ready in ${Math.floor(rateLimitSecondsLeft / 60)}m ${String(rateLimitSecondsLeft % 60).padStart(2, '0')}s`
                : 'Continue'}
            </button>
          </div>
        </form>
      ) : (
        <ReceiptReview
          details={{ merchantName, amount, category, purchasedAt, notes }}
          file={file}
          previewUrl={filePreview}
          isSubmitting={isSubmitting}
          isRateLimited={isRateLimited}
          onBack={handleBackToEdit}
          onConfirm={handleConfirmCreate}
        />
      )}
    </section>
  );
}

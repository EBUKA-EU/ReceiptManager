'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useReceiptOcr } from '@/hooks/use-receipt-ocr';
import { RECEIPT_CATEGORIES } from '@/lib/receipts/categories';

const ReceiptPdfPreview = dynamic(() => import('@/components/receipts/ReceiptPdfPreview'), {
  ssr: false,
  loading: () => <p className="p-2 text-xs text-muted-foreground">Loading PDF preview...</p>,
});

const acceptedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'] as const;
const ACCEPTED_STR = 'image/jpeg, image/png, application/pdf';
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

type FieldErrors = {
  merchant_name?: string;
  amount?: string;
  category?: string;
  purchased_at?: string;
  file?: string;
};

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
  /**
   * When the rate-limit cooldown ends (epoch ms), or null when not limited.
   * Counting down to a fixed time keeps the timer accurate, and the server is
   * asked for it on mount, so leaving the page and returning does not reset it.
   */
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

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

  const startRateLimitCountdown = useCallback((retryAfterMs: number) => {
    if (retryAfterMs <= 0) return;
    const current = Date.now();
    setNow(current);
    setCooldownEndsAt(current + retryAfterMs);
  }, []);

  // Restore any cooldown still running from an earlier upload.
  useEffect(() => {
    let cancelled = false;

    fetch('/api/receipts/cooldown', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ retry_after_ms?: number }>) : null))
      .then((payload) => {
        if (!cancelled && typeof payload?.retry_after_ms === 'number') {
          startRateLimitCountdown(payload.retry_after_ms);
        }
      })
      .catch(() => {
        // The server still enforces the cooldown; the timer is only a hint.
      });

    return () => {
      cancelled = true;
    };
  }, [startRateLimitCountdown]);

  // Tick once a second while a cooldown is running.
  useEffect(() => {
    if (cooldownEndsAt === null) return;

    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownEndsAt) setCooldownEndsAt(null);
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownEndsAt]);

  const rateLimitSecondsLeft =
    cooldownEndsAt === null ? 0 : Math.max(0, Math.ceil((cooldownEndsAt - now) / 1000));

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
      setFieldErrors({ file: 'Only JPG, PNG, or PDF files are allowed.' });
      return;
    }

    if (selected.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setFieldErrors({ file: `File must be smaller than ${MAX_FILE_SIZE_MB}MB.` });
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
      errors.file = 'Receipt file is required.';
    }

    if (file && !acceptedMimeTypes.includes(file.type as (typeof acceptedMimeTypes)[number])) {
      errors.file = 'Only JPG, PNG, or PDF files are allowed.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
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
          startRateLimitCountdown(payload.retry_after_ms);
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
      startRateLimitCountdown(cooldownMs);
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
          <div className="md:col-span-2">
            <label htmlFor="receipt_file" className="block text-sm font-medium text-foreground">
              Receipt file{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <div className="mt-2">
              <div
                className={`relative flex min-h-[120px] flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors ${
                  fieldErrors.file
                    ? 'border-red-400 bg-red-50'
                    : 'border-border bg-muted/30 hover:border-primary/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="receipt_file"
                  type="file"
                  // The chosen file is kept in state; this input is empty again after the
                  // preview step, and must not block the form then.
                  required={!file}
                  accept={ACCEPTED_STR}
                  onChange={handleFileChange}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  disabled={isSubmitting}
                  aria-label="Upload receipt image or PDF"
                />
                {file ? (
                  <div className="flex flex-col items-center gap-2 p-4">
                    {filePreview && file.type.startsWith('image/') ? (
                      <Image
                        src={filePreview}
                        alt="Receipt preview"
                        width={400}
                        height={300}
                        unoptimized
                        className="max-h-24 w-auto rounded object-contain"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded bg-muted">
                        <svg
                          className="h-6 w-6 text-muted-foreground"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.5}
                            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                          />
                        </svg>
                      </div>
                    )}
                    <span className="max-w-[200px] truncate text-sm text-foreground">
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        clearFile();
                      }}
                      // Sits above the invisible file input, which covers this whole area.
                      className="relative z-10 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-60"
                      disabled={isSubmitting}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 p-4 text-center">
                    <svg
                      className="h-10 w-10 text-muted-foreground"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                    <span className="text-sm text-muted-foreground">
                      Drag and drop or click to upload
                    </span>
                    <span className="text-xs text-muted-foreground">
                      JPG, PNG or PDF (max {MAX_FILE_SIZE_MB}MB)
                    </span>
                  </div>
                )}
              </div>
              {fieldErrors.file && <p className="mt-1 text-sm text-red-600">{fieldErrors.file}</p>}

              {/* Auto OCR status — shown while scanning or after completion */}
              {file && (isScanning || ocrMessage || ocrError) && (
                <div className="mt-3 flex flex-col gap-2" role="status" aria-live="polite">
                  {isScanning && (
                    <>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <svg
                          className="h-4 w-4 animate-spin"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        Scanning receipt… {ocrProgress > 0 ? `${ocrProgress}%` : ''}
                      </div>
                      {ocrProgress > 0 && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-200"
                            style={{ width: `${ocrProgress}%` }}
                          />
                        </div>
                      )}
                    </>
                  )}
                  {!isScanning && ocrMessage && !ocrError && (
                    <p className="text-sm text-emerald-700">{ocrMessage}</p>
                  )}
                  {ocrError && <p className="text-sm text-amber-600">{ocrError}</p>}
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-1">
            <label className="block text-sm font-medium text-foreground" htmlFor="merchant_name">
              Merchant name{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
            </label>
            <input
              id="merchant_name"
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
              <p className="mt-1 text-sm text-red-600">{fieldErrors.merchant_name}</p>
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
              <p className="mt-1 text-sm text-red-600">{fieldErrors.amount}</p>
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
              <p className="mt-1 text-sm text-red-600">{fieldErrors.category}</p>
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
              <p className="mt-1 text-sm text-red-600">{fieldErrors.purchased_at}</p>
            )}
            {dateWarning && !fieldErrors.purchased_at && (
              <p role="status" className="mt-1 text-sm text-amber-600">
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
        <div className="mt-6">
          <div className="rounded-xl border border-border bg-muted/30 p-6">
            <h3 className="text-lg font-semibold text-foreground">Review your receipt</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Confirm the details below before creating.
            </p>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Merchant</dt>
                <dd className="mt-1 text-sm text-foreground">{merchantName}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Amount</dt>
                <dd className="mt-1 text-sm text-foreground">${Number(amount).toFixed(2)} CAD</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Category</dt>
                <dd className="mt-1 text-sm text-foreground">{category}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Purchase date</dt>
                <dd className="mt-1 text-sm text-foreground">
                  {new Date(purchasedAt + 'T12:00:00').toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </dd>
              </div>
              {notes.trim() && (
                <div className="sm:col-span-2">
                  <dt className="text-sm font-medium text-muted-foreground">Notes</dt>
                  <dd className="mt-1 text-sm text-foreground">{notes}</dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Receipt file</dt>
                <dd className="mt-2">
                  {file ? (
                    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
                      {filePreview && file.type.startsWith('image/') ? (
                        <Image
                          src={filePreview}
                          alt="Receipt preview"
                          width={600}
                          height={400}
                          unoptimized
                          className="max-h-40 w-auto rounded-lg border border-border object-contain"
                        />
                      ) : filePreview && file.type === 'application/pdf' ? (
                        <ReceiptPdfPreview file={file} />
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-3">
                          <svg
                            className="h-8 w-8 text-muted-foreground"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.5}
                              d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                            />
                          </svg>
                          <span className="text-sm text-foreground">{file.name}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-sm text-red-600">Receipt file is required</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex items-stretch gap-3">
            <button
              type="button"
              onClick={handleBackToEdit}
              className="flex-1 rounded-lg border border-border px-4 py-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted sm:flex-none sm:px-6"
            >
              Back to edit
            </button>
            <button
              type="button"
              onClick={handleConfirmCreate}
              disabled={isSubmitting || isRateLimited}
              className="flex-1 rounded-lg bg-primary px-4 py-3 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:px-6"
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Creating receipt...
                </span>
              ) : (
                'Confirm and create'
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

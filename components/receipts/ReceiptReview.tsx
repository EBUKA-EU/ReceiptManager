'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Spinner from '@/components/receipts/Spinner';

const ReceiptPdfPreview = dynamic(() => import('@/components/receipts/ReceiptPdfPreview'), {
  ssr: false,
  loading: () => <p className="p-2 text-xs text-muted-foreground">Loading PDF preview...</p>,
});

type ReceiptReviewProps = {
  details: {
    merchantName: string;
    amount: string;
    category: string;
    purchasedAt: string;
    notes: string;
  };
  file: File | null;
  previewUrl: string | null;
  isSubmitting: boolean;
  isRateLimited: boolean;
  onBack: () => void;
  onConfirm: () => void;
};

/** The last step of adding a receipt: check the details, then create it. */
export default function ReceiptReview({
  details: { merchantName, amount, category, purchasedAt, notes },
  file,
  previewUrl,
  isSubmitting,
  isRateLimited,
  onBack,
  onConfirm,
}: ReceiptReviewProps) {
  return (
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
                  {previewUrl && file.type.startsWith('image/') ? (
                    <Image
                      src={previewUrl}
                      alt="Receipt preview"
                      width={600}
                      height={400}
                      unoptimized
                      className="max-h-40 w-auto rounded-lg border border-border object-contain"
                    />
                  ) : previewUrl && file.type === 'application/pdf' ? (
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
          onClick={onBack}
          className="flex-1 rounded-lg border border-border px-4 py-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted sm:flex-none sm:px-6"
        >
          Back to edit
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting || isRateLimited}
          className="flex-1 rounded-lg bg-primary px-4 py-3 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:px-6"
        >
          {isSubmitting ? (
            <span className="inline-flex items-center gap-2">
              <Spinner />
              Creating receipt...
            </span>
          ) : (
            'Confirm and create'
          )}
        </button>
      </div>
    </div>
  );
}

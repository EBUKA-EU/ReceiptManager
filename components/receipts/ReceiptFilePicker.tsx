'use client';

import type { ChangeEventHandler, Ref } from 'react';
import Image from 'next/image';
import Spinner from '@/components/receipts/Spinner';

const ACCEPTED_FILES = 'image/jpeg, image/png, application/pdf';

type ReceiptFilePickerProps = {
  inputRef: Ref<HTMLInputElement>;
  file: File | null;
  previewUrl: string | null;
  error?: string;
  disabled: boolean;
  maxSizeMb: number;
  scan: {
    isScanning: boolean;
    /** 0 to 100 */
    progress: number;
    message: string | null;
    error: string | null;
  };
  onChange: ChangeEventHandler<HTMLInputElement>;
  onRemove: () => void;
};

/** The upload area of the receipt form, with the progress of the text scan. */
export default function ReceiptFilePicker({
  inputRef,
  file,
  previewUrl,
  error,
  disabled,
  maxSizeMb,
  scan,
  onChange,
  onRemove,
}: ReceiptFilePickerProps) {
  return (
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
            error ? 'border-red-400 bg-red-50' : 'border-border bg-muted/30 hover:border-primary/50'
          }`}
        >
          <input
            ref={inputRef}
            id="receipt_file"
            type="file"
            // The chosen file is kept in state; this input is empty again after the
            // preview step, and must not block the form then.
            required={!file}
            accept={ACCEPTED_FILES}
            onChange={onChange}
            className="absolute inset-0 cursor-pointer opacity-0"
            disabled={disabled}
            aria-label="Upload receipt image or PDF"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'receipt_file-error' : undefined}
          />
          {file ? (
            <div className="flex flex-col items-center gap-2 p-4">
              {previewUrl && file.type.startsWith('image/') ? (
                <Image
                  src={previewUrl}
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
              <span className="max-w-[200px] truncate text-sm text-foreground">{file.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemove();
                }}
                // Sits above the invisible file input, which covers this whole area.
                className="relative z-10 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-60"
                disabled={disabled}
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
                JPG, PNG or PDF (max {maxSizeMb}MB)
              </span>
            </div>
          )}
        </div>
        {error && (
          <p id="receipt_file-error" role="alert" className="mt-1 text-sm text-red-600">
            {error}
          </p>
        )}

        {/* Auto OCR status — shown while scanning or after completion */}
        {file && (scan.isScanning || scan.message || scan.error) && (
          <div className="mt-3 flex flex-col gap-2" role="status" aria-live="polite">
            {scan.isScanning && (
              <>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner />
                  Scanning receipt… {scan.progress > 0 ? `${scan.progress}%` : ''}
                </div>
                {scan.progress > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-200"
                      style={{ width: `${scan.progress}%` }}
                    />
                  </div>
                )}
              </>
            )}
            {!scan.isScanning && scan.message && !scan.error && (
              <p className="text-sm text-emerald-700">{scan.message}</p>
            )}
            {scan.error && <p className="text-sm text-amber-600">{scan.error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

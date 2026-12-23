'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import { RECEIPT_CATEGORIES } from '@/lib/receipts/categories';

type Props = {
  isPro: boolean;
};

function formatDateForInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function ExportReceiptsButton({ isPro }: Props) {
  const today = formatDateForInput(new Date());
  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  const defaultStart = formatDateForInput(threeMonthsAgo);

  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('pdf');
  // None ticked means every category.
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isPro) {
    return (
      <div className="flex w-full flex-col items-center gap-1 sm:w-auto sm:items-end">
        <button
          type="button"
          disabled
          className="w-full cursor-not-allowed rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground sm:w-auto"
          aria-disabled="true"
        >
          Export Report
        </button>
        {PRO_CHECKOUT_ENABLED ? (
          <Link href="/pricing" className="text-xs font-medium text-primary hover:underline">
            Pro feature — Upgrade to export
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">Pro feature — coming soon</span>
        )}
      </div>
    );
  }

  async function handleExport() {
    setError(null);

    if (!startDate || !endDate) {
      setError('Please select both a start and end date.');
      return;
    }

    if (endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }

    setLoading(true);

    try {
      const params = new URLSearchParams({ startDate, endDate, format });
      for (const category of categories) params.append('category', category);
      const url = `/api/receipts/export?${params.toString()}`;
      const res = await fetch(url);

      if (!res.ok) {
        let message = 'Export failed. Please try again.';
        try {
          const contentType = res.headers.get('content-type') ?? '';
          if (contentType.includes('application/json')) {
            const payload = (await res.json()) as { error?: string; message?: string };
            message = payload.error || payload.message || message;
          } else {
            const text = await res.text();
            if (text.trim()) {
              message = text;
            }
          }
        } catch {
          // Ignore parsing errors and fall back to the default message.
        }
        throw new Error(message);
      }

      // Trigger browser file download from the binary response.
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const disposition = res.headers.get('content-disposition') ?? '';
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      anchor.href = objectUrl;
      anchor.download =
        filenameMatch?.[1] ??
        `receipts-${startDate}-to-${endDate}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
      document.body.appendChild(anchor);
      anchor.click();
      setOpen(false);
      setTimeout(() => {
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      }, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full sm:w-auto">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setError(null);
        }}
        className="w-full rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:w-auto"
      >
        Export Report
      </button>

      {open && (
        <div className="absolute left-1/2 top-full z-10 mt-2 w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-border bg-background p-4 shadow-lg sm:left-auto sm:right-0 sm:w-72 sm:translate-x-0">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Export receipt report</h3>

          <div className="space-y-3">
            <div>
              <label htmlFor="export-format" className="mb-1 block text-xs text-muted-foreground">
                Format
              </label>
              <select
                id="export-format"
                value={format}
                onChange={(e) => setFormat(e.target.value === 'pdf' ? 'pdf' : 'xlsx')}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="pdf">PDF report</option>
                <option value="xlsx">Excel spreadsheet</option>
              </select>
            </div>

            <div>
              <label htmlFor="export-start" className="mb-1 block text-xs text-muted-foreground">
                From
              </label>
              <input
                id="export-start"
                type="date"
                value={startDate}
                max={today}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div>
              <label htmlFor="export-end" className="mb-1 block text-xs text-muted-foreground">
                To
              </label>
              <input
                id="export-end"
                type="date"
                value={endDate}
                max={today}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <fieldset>
              <div className="mb-1 flex items-center justify-between">
                <legend className="text-xs text-muted-foreground">
                  Categories{categories.length === 0 ? ' (all)' : ` (${categories.length})`}
                </legend>
                {categories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCategories([])}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid max-h-40 grid-cols-2 gap-x-2 gap-y-1 overflow-y-auto rounded-md border border-border p-2">
                {RECEIPT_CATEGORIES.map((category) => (
                  <label
                    key={category}
                    className="flex items-center gap-1.5 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={categories.includes(category)}
                      onChange={(e) =>
                        setCategories((current) =>
                          e.target.checked
                            ? [...current, category]
                            : current.filter((value) => value !== category)
                        )
                      }
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    {category}
                  </label>
                ))}
              </div>
            </fieldset>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleExport}
                disabled={loading}
                className="flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? 'Generating…' : format === 'pdf' ? 'Download PDF' : 'Download Excel'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

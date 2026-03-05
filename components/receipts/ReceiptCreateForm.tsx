'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const acceptedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'] as const;

type CreateReceiptResponse = {
  data?: {
    id: string;
    merchant_name: string;
    amount: number;
    receipt_image_url: string | null;
  };
  message?: string;
};

export default function ReceiptCreateForm() {
  const router = useRouter();

  const [merchantName, setMerchantName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [purchasedAt, setPurchasedAt] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const resetForm = () => {
    setMerchantName('');
    setAmount('');
    setCategory('');
    setPurchasedAt('');
    setNotes('');
    setFile(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!merchantName.trim()) {
      setErrorMessage('Merchant name is required.');
      return;
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setErrorMessage('Amount must be a non-negative number.');
      return;
    }

    if (file && !acceptedMimeTypes.includes(file.type as (typeof acceptedMimeTypes)[number])) {
      setErrorMessage('Only JPG, PNG, or PDF files are allowed.');
      return;
    }

    setIsSubmitting(true);

    const formData = new FormData();
    formData.append('merchant_name', merchantName.trim());
    formData.append('amount', parsedAmount.toString());

    if (category.trim()) {
      formData.append('category', category.trim());
    }

    if (purchasedAt) {
      formData.append('purchased_at', purchasedAt);
    }

    if (notes.trim()) {
      formData.append('notes', notes.trim());
    }

    if (file) {
      formData.append('receipt_file', file);
    }

    try {
      const response = await fetch('/api/receipts', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as CreateReceiptResponse & { error?: string };

      if (!response.ok) {
        setErrorMessage(payload.message ?? payload.error ?? 'Failed to create receipt.');
        return;
      }

      setSuccessMessage('Receipt created successfully.');
      resetForm();
      router.refresh();
    } catch {
      setErrorMessage('Network error while creating receipt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mt-8 rounded-xl border border-border bg-background p-6">
      <h2 className="text-xl font-semibold text-foreground">Add Receipt</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Upload JPG, PNG, or PDF receipts. Files are stored in private Supabase Storage.
      </p>

      <form onSubmit={onSubmit} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="md:col-span-1">
          <label className="block text-sm font-medium text-foreground" htmlFor="merchant_name">
            Merchant name
          </label>
          <input
            id="merchant_name"
            required
            value={merchantName}
            onChange={(e) => setMerchantName(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
            placeholder="Costco"
          />
        </div>

        <div className="md:col-span-1">
          <label className="block text-sm font-medium text-foreground" htmlFor="amount">
            Amount
          </label>
          <input
            id="amount"
            type="number"
            min="0"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
            placeholder="24.95"
          />
        </div>

        <div className="md:col-span-1">
          <label className="block text-sm font-medium text-foreground" htmlFor="category">
            Category
          </label>
          <input
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
            placeholder="Groceries"
          />
        </div>

        <div className="md:col-span-1">
          <label className="block text-sm font-medium text-foreground" htmlFor="purchased_at">
            Purchase date
          </label>
          <input
            id="purchased_at"
            type="date"
            value={purchasedAt}
            onChange={(e) => setPurchasedAt(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-foreground" htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-2 block min-h-24 w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
            placeholder="Optional details"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-foreground" htmlFor="receipt_file">
            Receipt file (optional)
          </label>
          <input
            id="receipt_file"
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground"
          />
        </div>

        {errorMessage && (
          <p className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMessage}
          </p>
        )}

        {successMessage && (
          <p className="md:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {successMessage}
          </p>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Saving receipt...' : 'Create receipt'}
          </button>
        </div>
      </form>
    </section>
  );
}

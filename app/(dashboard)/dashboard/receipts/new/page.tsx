import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import ReceiptCreateForm from '@/components/receipts/ReceiptCreateForm';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Add Receipt',
  description: 'Create a new receipt entry.',
  openGraph: {
    title: 'Add Receipt',
    description: 'Create a new receipt entry.',
  },
};

export default async function NewReceiptPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 sm:mb-5">
          <Link
            href="/dashboard/receipts"
            className="inline-flex w-fit items-center justify-center py-1 text-foreground transition-colors hover:text-primary sm:hidden"
            aria-label="Back to receipts"
          >
            <ArrowLeft className="h-6 w-6" />
          </Link>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <div className="text-center sm:text-left">
              <h1 className="text-3xl font-bold text-foreground">Add Receipt</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Upload a receipt document and capture expense details.
              </p>
            </div>

            <Link
              href="/dashboard/receipts"
              className="hidden shrink-0 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:inline-flex"
            >
              Back to Receipts
            </Link>
          </div>
        </div>

        <ReceiptCreateForm />
      </div>
    </div>
  );
}

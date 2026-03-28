import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import ReceiptCreateForm from '@/components/receipts/ReceiptCreateForm';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Add Receipt',
  description: 'Create a new receipt entry.',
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
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Add Receipt</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Upload a receipt document and capture expense details.
            </p>
          </div>
          <Link
            href="/dashboard/receipts"
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Back to Receipts
          </Link>
        </div>

        <ReceiptCreateForm />
      </div>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import ReceiptEditForm from '@/components/receipts/ReceiptEditForm';
import { createServerSupabaseClient } from '@/lib/supabase/server';

type EditReceiptPageProps = {
  params: Promise<{
    receiptId: string;
  }>;
};

export async function generateMetadata({ params }: EditReceiptPageProps): Promise<Metadata> {
  const { receiptId } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { title: 'Edit Receipt', description: 'Sign in to edit your receipt.' };
  }

  const { data: receipt } = await supabase
    .from('receipts')
    .select('merchant_name, amount, currency')
    .eq('id', receiptId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  if (!receipt) {
    return { title: 'Receipt Not Found', description: 'This receipt does not exist.' };
  }

  const title = `Edit — ${receipt.merchant_name}`;
  const description = `Edit receipt from ${receipt.merchant_name} (${new Intl.NumberFormat('en-US', { style: 'currency', currency: receipt.currency || 'USD' }).format(receipt.amount)}).`;

  return {
    title,
    description,
    openGraph: { title, description },
  };
}

export default async function EditReceiptPage({ params }: EditReceiptPageProps) {
  // Resolve the dynamic route param for the receipt being edited.
  const { receiptId } = await params;

  // Use server-side Supabase client to enforce auth and owner-based reads.
  const supabase = await createServerSupabaseClient();

  // Resolve current user to protect this page.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect anonymous visitors to login before querying receipt data.
  if (!user) {
    redirect('/login');
  }

  // Fetch the target receipt only if it belongs to the logged-in user.
  const { data: receipt, error } = await supabase
    .from('receipts')
    .select('id, merchant_name, amount, category, notes, purchased_at, receipt_image_url')
    .eq('id', receiptId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  // Return a 404 page for missing receipts or query failures.
  if (error || !receipt) {
    notFound();
  }

  return (
    // Page shell for the edit flow.
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        {/* Header with context and navigation back to receipts. */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Edit Receipt</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Update details for this expense record.
            </p>
          </div>
          <Link
            href="/dashboard/receipts"
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Back to Receipts
          </Link>
        </div>

        {/* Form section renders editable fields and submit logic. */}
        <section className="mt-6 rounded-xl border border-border bg-background p-6">
          <ReceiptEditForm receipt={receipt} />
        </section>
      </div>
    </div>
  );
}

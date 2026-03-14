// Main authenticated dashboard page.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptList, { type ReceiptListItem } from '@/components/receipts/ReceiptList';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your personal dashboard.',
};

export default async function DashboardPage() {
  // Create a server-side Supabase client so we can read session and user data.
  const supabase = await createServerSupabaseClient();

  // Resolve the currently authenticated user for route protection.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Guard the dashboard route so only logged-in users can access it.
  if (!user) {
    redirect('/login');
  }

  // Fetch only this user's receipts, newest first, for the list component.
  const { data: receipts, error: receiptsError } = await supabase
    .from('receipts')
    .select('id, merchant_name, amount, category, purchased_at, currency')
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .order('purchased_at', { ascending: false });

  if (receiptsError) {
    console.error('Failed to load receipts for dashboard:', receiptsError);
    throw new Error('Failed to load receipts');
  }

  // Normalize nullable query output into the exact client component input type.
  const safeReceipts: ReceiptListItem[] = (receipts ?? []).map((receipt) => ({
    id: receipt.id,
    merchant_name: receipt.merchant_name,
    amount: receipt.amount,
    category: receipt.category,
    purchased_at: receipt.purchased_at,
    currency: receipt.currency,
  }));

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* --- Header --- */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
            <p className="mt-2 text-muted-foreground">
              Welcome back, {user.email}. Here&apos;s an overview of your receipts.
            </p>
          </div>
          <Link
            href="/dashboard/receipts/new"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            + Add receipt
          </Link>
        </div>

        {/* --- Stat Cards --- */}
        {/* STUDENT: Replace these with real data from your database */}
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 1]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 2]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 3]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 4]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
        </div>

        {/* Render existing receipts with empty state + edit/delete actions. */}
        <ReceiptList initialReceipts={safeReceipts} />

        {/* --- Main Content Area --- */}
        <div className="mt-8 rounded-xl border border-border bg-background p-8">
          <h2 className="text-xl font-semibold text-foreground">[Dashboard Content]</h2>
          <p className="mt-4 text-muted-foreground">
            This is where your main dashboard content will go. You might include:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-sm text-muted-foreground">
            <li>Recent activity feed</li>
            <li>Data tables or lists</li>
            <li>Charts and visualizations</li>
            <li>Quick action buttons</li>
            <li>Notifications or alerts</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

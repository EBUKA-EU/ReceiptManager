// Main authenticated dashboard page.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptList, { type ReceiptListItem } from '@/components/receipts/ReceiptList';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your personal dashboard.',
};

function formatAmount(value: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(value);
}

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

  const entitlements = await resolveUserEntitlements(user.id);
  let usageQuery = supabase
    .from('receipts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', entitlements.billingCycleStart);

  if (entitlements.billingCycleEnd) {
    usageQuery = usageQuery.lt('created_at', entitlements.billingCycleEnd);
  }

  const { count: usedThisMonthCount, error: usageCountError } = await usageQuery;

  if (usageCountError) {
    console.error('Failed to load monthly receipt usage:', usageCountError);
    throw new Error('Failed to load monthly receipt usage');
  }

  const usedThisMonth = usedThisMonthCount ?? 0;
  const hasReceiptLimit = entitlements.monthlyReceiptLimit !== null;
  const isReceiptCreateBlocked = isReceiptLimitReached(
    usedThisMonth,
    entitlements.monthlyReceiptLimit
  );

  // Compute metrics from the authenticated user's receipts (Closes #39).
  // For spend totals, sum only receipts in the primary currency to avoid
  // mixing currencies (e.g. 50 EUR + 100 USD would incorrectly show as "$150").
  const currencyCounts = safeReceipts.reduce<Record<string, number>>((acc, r) => {
    const c = r.currency || 'USD';
    acc[c] = (acc[c] ?? 0) + 1;
    return acc;
  }, {});
  const primaryCurrency =
    Object.entries(currencyCounts).sort(([, a], [, b]) => b - a)[0]?.[0] ?? 'USD';

  const primaryReceipts = safeReceipts.filter((r) => (r.currency || 'USD') === primaryCurrency);
  const receiptsInOtherCurrencies = safeReceipts.length - primaryReceipts.length;

  const totalReceipts = safeReceipts.length;
  const totalSpend = primaryReceipts.reduce((sum, r) => sum + r.amount, 0);

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonthSpend = primaryReceipts.reduce((sum, r) => {
    const purchasedAt = new Date(r.purchased_at);
    return purchasedAt >= thisMonthStart ? sum + r.amount : sum;
  }, 0);

  // Top category by total spend in primary currency only.
  const categoryTotals = primaryReceipts.reduce<Record<string, number>>((acc, r) => {
    const cat = r.category?.trim() || 'Uncategorized';
    acc[cat] = (acc[cat] ?? 0) + r.amount;
    return acc;
  }, {});
  const topCategory = Object.entries(categoryTotals).sort(([, a], [, b]) => b - a)[0]?.[0] ?? '—';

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
            {hasReceiptLimit && entitlements.monthlyReceiptLimit !== null && (
              <p className="mt-2 text-sm text-muted-foreground">
                Billing period uploads used: {usedThisMonth} / {entitlements.monthlyReceiptLimit}
              </p>
            )}
          </div>
          {isReceiptCreateBlocked ? (
            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                disabled
                className="cursor-not-allowed rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground"
                aria-disabled="true"
              >
                + Add receipt
              </button>
              <Link href="/pricing" className="text-xs font-medium text-primary hover:underline">
                Limit reached. Upgrade to Pro
              </Link>
            </div>
          ) : (
            <Link
              href="/dashboard/receipts/new"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              + Add receipt
            </Link>
          )}
        </div>

        {/* --- Stat Cards --- */}
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Total Receipts</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{totalReceipts}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">
              This Month {primaryCurrency && `(${primaryCurrency})`}
            </p>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {formatAmount(thisMonthSpend, primaryCurrency)}
            </p>
            {receiptsInOtherCurrencies > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {receiptsInOtherCurrencies} receipt
                {receiptsInOtherCurrencies !== 1 ? 's' : ''} in other currencies excluded
              </p>
            )}
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Top Category</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{topCategory}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">
              Total Spend {primaryCurrency && `(${primaryCurrency})`}
            </p>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {formatAmount(totalSpend, primaryCurrency)}
            </p>
            {receiptsInOtherCurrencies > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {receiptsInOtherCurrencies} receipt
                {receiptsInOtherCurrencies !== 1 ? 's' : ''} in other currencies excluded
              </p>
            )}
          </div>
        </div>

        {/* Render existing receipts with empty state + edit/delete actions. */}
        <ReceiptList initialReceipts={safeReceipts} />
      </div>
    </div>
  );
}

// /dashboard/receipts — dedicated receipts management page.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import ReceiptList, { type ReceiptListItem } from '@/components/receipts/ReceiptList';
import PageHeader from '@/components/dashboard/PageHeader';
import ExportReceiptsButton from '@/components/receipts/ExportReceiptsButton';

export const metadata: Metadata = {
  title: 'My Receipts',
  description: 'View, edit, and manage all your receipts.',
};

export default async function DashboardReceiptsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: rawReceipts, error } = await supabase
    .from('receipts')
    .select('id, merchant_name, amount, category, purchased_at, currency')
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .order('purchased_at', { ascending: false });

  if (error) {
    throw new Error('Failed to load receipts');
  }

  const receipts: ReceiptListItem[] = (rawReceipts ?? []).map((r) => ({
    id: r.id,
    merchant_name: r.merchant_name,
    amount: r.amount,
    category: r.category,
    purchased_at: r.purchased_at,
    currency: r.currency,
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
  const { count: usedThisMonth } = await usageQuery;
  const isBlocked = isReceiptLimitReached(usedThisMonth ?? 0, entitlements.monthlyReceiptLimit);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="My Receipts"
          description={
            entitlements.monthlyReceiptLimit !== null
              ? `${usedThisMonth ?? 0} / ${entitlements.monthlyReceiptLimit} uploads used this billing period`
              : `${receipts.length} total receipt${receipts.length !== 1 ? 's' : ''}`
          }
        >
          <div className="flex w-full flex-col items-center gap-2 sm:w-auto sm:flex-row sm:items-start">
            <ExportReceiptsButton isPro={entitlements.plan !== 'free'} />
            {isBlocked ? (
              <div className="flex w-full flex-col items-center gap-1 text-center sm:w-auto sm:items-end sm:text-right">
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground sm:w-auto"
                  aria-disabled="true"
                >
                  + Add receipt
                </button>
                <Link href="/pricing" className="text-xs font-medium text-primary hover:underline">
                  Limit reached — Upgrade to Pro
                </Link>
              </div>
            ) : (
              <Link
                href="/dashboard/receipts/new"
                className="w-full rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
              >
                + Add receipt
              </Link>
            )}
          </div>
        </PageHeader>

        <ReceiptList initialReceipts={receipts} />
      </div>
    </div>
  );
}

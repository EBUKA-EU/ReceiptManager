// /dashboard/receipts — dedicated receipts management page.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import ReceiptList, { type ReceiptListItem } from '@/components/receipts/ReceiptList';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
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
          <div className="flex flex-wrap items-start gap-2">
            <ExportReceiptsButton isPro={entitlements.plan !== 'free'} />
            {isBlocked ? (
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  disabled
                  className="cursor-not-allowed rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground"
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
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                + Add receipt
              </Link>
            )}
          </div>
        </PageHeader>

        <SectionCard title="Receipts">
          <ReceiptList initialReceipts={receipts} />
        </SectionCard>
      </div>
    </div>
  );
}

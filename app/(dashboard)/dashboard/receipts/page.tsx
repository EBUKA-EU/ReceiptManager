// /dashboard/receipts — dedicated receipts management page.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { buildIlikeSearchFilter } from '@/lib/security/postgrest-filter';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import type { ReceiptListItem } from '@/components/receipts/ReceiptList';
import InfiniteReceiptList from '@/components/receipts/InfiniteReceiptList';
import PageHeader from '@/components/dashboard/PageHeader';
import ExportReceiptsButton from '@/components/receipts/ExportReceiptsButton';
import ListFilters from '@/components/dashboard/ListFilters';
import { getSearchParam, type SearchParamsInput } from '@/lib/dashboard/listing';

export const metadata: Metadata = {
  title: 'My Receipts',
  description: 'View, edit, and manage all your receipts.',
  openGraph: {
    title: 'My Receipts',
    description: 'View, edit, and manage all your receipts.',
  },
};

const PAGE_SIZE = 10;

type DashboardReceiptsPageProps = {
  searchParams: Promise<SearchParamsInput>;
};

export default async function DashboardReceiptsPage({ searchParams }: DashboardReceiptsPageProps) {
  const resolvedSearchParams = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const query = getSearchParam(resolvedSearchParams, 'q').trim();
  const category = getSearchParam(resolvedSearchParams, 'category');

  const { data: categoryRows } = await supabase
    .from('receipts')
    .select('category')
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .not('category', 'is', null);

  const categoryOptions = Array.from(
    new Set((categoryRows ?? []).map((row) => row.category?.trim()).filter(Boolean))
  ) as string[];

  let receiptsBaseQuery = supabase
    .from('receipts')
    .select('id, merchant_name, amount, category, purchased_at, currency', { count: 'exact' })
    .eq('user_id', user.id)
    .is('deleted_at', null);

  if (query) {
    receiptsBaseQuery = receiptsBaseQuery.or(
      buildIlikeSearchFilter(['merchant_name', 'category'], query)
    );
  }

  if (category) {
    receiptsBaseQuery = receiptsBaseQuery.eq('category', category);
  }

  const { count: totalCount, error: countError } = await receiptsBaseQuery;

  if (countError) {
    throw new Error('Failed to load receipt count');
  }

  const { data: rawReceipts, error } = await receiptsBaseQuery
    .order('purchased_at', { ascending: false })
    // Tie-breaker: same order as /api/receipts, so "Load more" continues the
    // same sequence even when receipts share a purchase date.
    .order('id', { ascending: false })
    .range(0, PAGE_SIZE - 1);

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
              : `${totalCount ?? 0} total receipt${(totalCount ?? 0) !== 1 ? 's' : ''}`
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
                {PRO_CHECKOUT_ENABLED ? (
                  <Link
                    href="/pricing"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Limit reached — Upgrade to Pro
                  </Link>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Limit reached — resets next billing period
                  </span>
                )}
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

        <ListFilters
          key={`dashboard-receipts-${query}-${category}`}
          pathname="/dashboard/receipts"
          searchValue={query}
          searchPlaceholder="Search by merchant or category"
          clearHref="/dashboard/receipts"
          filters={[
            {
              name: 'category',
              label: 'Category',
              value: category,
              options: [
                { label: 'All categories', value: '' },
                ...categoryOptions.map((value) => ({ label: value, value })),
              ],
            },
          ]}
        />

        <InfiniteReceiptList
          initialReceipts={receipts}
          totalCount={totalCount ?? 0}
          pageSize={PAGE_SIZE}
          query={query}
          category={category}
        />
      </div>
    </div>
  );
}

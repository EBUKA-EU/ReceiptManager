// Server-side data queries for the user dashboard.
// All functions take a Supabase client so the auth context is explicit.
// Pages import these instead of writing inline queries.

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import type { Database } from '@/lib/supabase/types';
import type { ReceiptListItem } from '@/components/receipts/ReceiptList';
import { resolveUserEntitlements, isReceiptLimitReached } from '@/lib/billing/entitlements';
import { APP_CURRENCY } from '@/lib/currency';

export type UserDashboardMetrics = {
  totalReceipts: number;
  primaryCurrency: string;
  thisMonthSpend: number;
  totalSpend: number;
  topCategory: string;
  receiptsInOtherCurrencies: number;
  usedThisMonth: number;
  entitlements: Awaited<ReturnType<typeof resolveUserEntitlements>>;
  isReceiptCreateBlocked: boolean;
};

export type UserActivityItem = {
  id: string;
  type: 'signup' | 'receipt';
  timestamp: string;
  description: string;
};

function buildUserActivityFeed(
  profile:
    | {
        created_at: string;
      }
    | null
    | undefined,
  receipts: Array<{
    id: string;
    merchant_name: string;
    created_at: string;
  }>
): UserActivityItem[] {
  const activityFeed: UserActivityItem[] = receipts.map((receipt) => ({
    id: `receipt-${receipt.id}`,
    type: 'receipt',
    timestamp: receipt.created_at,
    description: `You uploaded a receipt from ${receipt.merchant_name}`,
  }));

  if (profile?.created_at) {
    activityFeed.push({
      id: 'signup-current-user',
      type: 'signup',
      timestamp: profile.created_at,
      description: 'You created your account',
    });
  }

  return activityFeed.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export async function getUserActivityFeed(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<UserActivityItem[]> {
  const [
    { data: profile, error: profileError },
    { data: rawActivityReceipts, error: receiptsError },
  ] = await Promise.all([
    supabase.from('profiles').select('created_at').eq('id', userId).maybeSingle(),
    supabase
      .from('receipts')
      .select('id, merchant_name, created_at')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
  ]);

  if (profileError || receiptsError) {
    throw new Error('Failed to load activity feed');
  }

  return buildUserActivityFeed(profile, rawActivityReceipts ?? []);
}

/**
 * Fetches receipts and computes analytics metrics for the user dashboard.
 */
export async function getUserDashboardData(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<{
  receipts: ReceiptListItem[];
  activityFeed: UserActivityItem[];
  metrics: UserDashboardMetrics;
}> {
  const [{ data: profile, error: profileError }, { data: rawReceipts, error: receiptsError }] =
    await Promise.all([
      supabase.from('profiles').select('created_at').eq('id', userId).maybeSingle(),
      // Totals need every receipt, not just the first 1000 the API returns.
      fetchAllRows((from, to) =>
        supabase
          .from('receipts')
          .select('id, merchant_name, amount, category, purchased_at, currency, created_at')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .order('purchased_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      ),
    ]);

  if (profileError || receiptsError) {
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

  const entitlements = await resolveUserEntitlements(userId);

  let usageQuery = supabase
    .from('receipts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', entitlements.billingCycleStart);

  if (entitlements.billingCycleEnd) {
    usageQuery = usageQuery.lt('created_at', entitlements.billingCycleEnd);
  }

  const { count: usedThisMonthCount, error: usageCountError } = await usageQuery;
  if (usageCountError) {
    throw new Error('Failed to load monthly receipt usage');
  }

  const usedThisMonth = usedThisMonthCount ?? 0;
  const receiptRows = rawReceipts ?? [];

  // Determine primary currency by frequency
  const currencyCounts = receiptRows.reduce<Record<string, number>>((acc, receipt) => {
    const c = receipt.currency || APP_CURRENCY;
    acc[c] = (acc[c] ?? 0) + 1;
    return acc;
  }, {});
  const primaryCurrency =
    Object.entries(currencyCounts).sort(([, a], [, b]) => b - a)[0]?.[0] ?? APP_CURRENCY;

  const primaryReceipts = receiptRows.filter(
    (receipt) => (receipt.currency || APP_CURRENCY) === primaryCurrency
  );
  const receiptsInOtherCurrencies = receiptRows.length - primaryReceipts.length;

  // Count spending by purchase date, not upload date, so an old receipt added
  // today stays out of this month. Purchase dates are stored as midnight UTC, so
  // compare the "YYYY-MM" part in UTC.
  const thisMonth = new Date().toISOString().slice(0, 7);
  const thisMonthSpend = primaryReceipts.reduce((sum, receipt) => {
    return new Date(receipt.purchased_at).toISOString().startsWith(thisMonth)
      ? sum + receipt.amount
      : sum;
  }, 0);

  const totalSpend = primaryReceipts.reduce((sum, receipt) => sum + receipt.amount, 0);

  const categoryTotals = primaryReceipts.reduce<Record<string, number>>((acc, receipt) => {
    const cat = receipt.category?.trim() || 'Uncategorized';
    acc[cat] = (acc[cat] ?? 0) + receipt.amount;
    return acc;
  }, {});
  const topCategory = Object.entries(categoryTotals).sort(([, a], [, b]) => b - a)[0]?.[0] ?? '—';
  const activityFeed = buildUserActivityFeed(
    profile,
    (rawReceipts ?? []).map((receipt) => ({
      id: receipt.id,
      merchant_name: receipt.merchant_name,
      created_at: receipt.created_at,
    }))
  );

  return {
    receipts,
    activityFeed,
    metrics: {
      totalReceipts: receipts.length,
      primaryCurrency,
      thisMonthSpend,
      totalSpend,
      topCategory,
      receiptsInOtherCurrencies,
      usedThisMonth,
      entitlements,
      isReceiptCreateBlocked: isReceiptLimitReached(
        usedThisMonth,
        entitlements.monthlyReceiptLimit
      ),
    },
  };
}

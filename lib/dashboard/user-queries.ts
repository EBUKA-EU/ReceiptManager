// Server-side data queries for the user dashboard.
// All functions take a Supabase client so the auth context is explicit.
// Pages import these instead of writing inline queries.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import type { ReceiptListItem } from '@/components/receipts/ReceiptList';
import { resolveUserEntitlements, isReceiptLimitReached } from '@/lib/billing/entitlements';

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
      supabase
        .from('receipts')
        .select('id, merchant_name, amount, category, purchased_at, currency, created_at')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('purchased_at', { ascending: false }),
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

  // Determine primary currency by frequency
  const currencyCounts = receipts.reduce<Record<string, number>>((acc, r) => {
    const c = r.currency || 'USD';
    acc[c] = (acc[c] ?? 0) + 1;
    return acc;
  }, {});
  const primaryCurrency =
    Object.entries(currencyCounts).sort(([, a], [, b]) => b - a)[0]?.[0] ?? 'USD';

  const primaryReceipts = receipts.filter((r) => (r.currency || 'USD') === primaryCurrency);
  const receiptsInOtherCurrencies = receipts.length - primaryReceipts.length;

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonthSpend = primaryReceipts.reduce((sum, r) => {
    return new Date(r.purchased_at) >= thisMonthStart ? sum + r.amount : sum;
  }, 0);

  const totalSpend = primaryReceipts.reduce((sum, r) => sum + r.amount, 0);

  const categoryTotals = primaryReceipts.reduce<Record<string, number>>((acc, r) => {
    const cat = r.category?.trim() || 'Uncategorized';
    acc[cat] = (acc[cat] ?? 0) + r.amount;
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

// Main authenticated dashboard page — overview metrics and recent receipts.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserDashboardData } from '@/lib/dashboard/user-queries';
import ReceiptList from '@/components/receipts/ReceiptList';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';
import EmptyState from '@/components/dashboard/EmptyState';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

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

function formatRelativeTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const diffMs = Date.now() - parsed.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 1) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return diffMonths < 12 ? `${diffMonths}mo ago` : `${Math.floor(diffMonths / 12)}y ago`;
}

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { receipts, activityFeed, metrics } = await getUserDashboardData(supabase, user.id);

  const {
    totalReceipts,
    primaryCurrency,
    thisMonthSpend,
    totalSpend,
    topCategory,
    receiptsInOtherCurrencies,
    usedThisMonth,
    entitlements,
  } = metrics;

  const hasReceiptLimit = entitlements.monthlyReceiptLimit !== null;
  const currencyLabel = primaryCurrency ? `(${primaryCurrency})` : '';
  const currencyNote =
    receiptsInOtherCurrencies > 0
      ? `${receiptsInOtherCurrencies} receipt${receiptsInOtherCurrencies !== 1 ? 's' : ''} in other currencies excluded`
      : undefined;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Dashboard"
          description={`Welcome back, ${user.email}. Here's an overview of your receipts.${
            hasReceiptLimit && entitlements.monthlyReceiptLimit !== null
              ? ` · Billing period: ${usedThisMonth} / ${entitlements.monthlyReceiptLimit} uploads used`
              : ''
          }`}
        />

        {/* Stat Cards */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <AnalyticsCard label="Total Receipts" value={totalReceipts} />
          <AnalyticsCard
            label={`This Month ${currencyLabel}`}
            value={formatAmount(thisMonthSpend, primaryCurrency)}
            note={currencyNote}
          />
          <AnalyticsCard label="Top Category" value={topCategory} />
          <AnalyticsCard
            label={`Total Spend ${currencyLabel}`}
            value={formatAmount(totalSpend, primaryCurrency)}
            note={currencyNote}
          />
        </div>

        {/* Recent Receipts */}
        <SectionCard title="Recent Receipts">
          <ReceiptList initialReceipts={receipts.slice(0, 5)} />
          {receipts.length > 5 && (
            <p className="mt-4 text-sm text-muted-foreground">
              To view all receipts, go to{' '}
              <Link href="/dashboard/receipts" className="font-medium text-primary hover:underline">
                Receipts
              </Link>
              .
            </p>
          )}
        </SectionCard>

        <SectionCard title="Recent Activity">
          {activityFeed.length > 0 ? (
            <>
              <ul className="space-y-3">
                {activityFeed.slice(0, 5).map((activity) => (
                  <li
                    key={activity.id}
                    className="flex items-center gap-4 rounded-lg bg-muted/50 p-4"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm">
                      {activity.type === 'signup' ? '👤' : '🧾'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{activity.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatRelativeTime(activity.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              {activityFeed.length > 5 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  To view all activities, go to{' '}
                  <Link
                    href="/dashboard/activity"
                    className="font-medium text-primary hover:underline"
                  >
                    My Activities
                  </Link>
                  .
                </p>
              )}
            </>
          ) : (
            <EmptyState message="No activity recorded yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

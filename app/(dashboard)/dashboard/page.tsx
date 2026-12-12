// Main authenticated dashboard page — overview metrics and recent receipts.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LayoutDashboard, Sparkles } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserDashboardData } from '@/lib/dashboard/user-queries';
import ReceiptList from '@/components/receipts/ReceiptList';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';
import DashboardAssistantChatbot from '@/components/dashboard/DashboardAssistantChatbot';
import { AI_CHATBOTS_ENABLED } from '@/config/ai';
import EmptyState from '@/components/dashboard/EmptyState';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your personal receipt management dashboard.',
  openGraph: {
    title: 'Dashboard',
    description: 'Your personal receipt management dashboard.',
  },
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

  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'full_name, plan_type, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end'
    )
    .eq('id', user.id)
    .maybeSingle();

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
  const displayName =
    profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
    user.email?.split('@')[0] ||
    'there';
  const showPastDueBanner = profile?.subscription_status === 'past_due';
  const paymentRetryDeadline = profile?.subscription_current_period_end
    ? new Date(profile.subscription_current_period_end).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {showPastDueBanner && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
                  Payment action needed
                </p>
                <p className="text-sm sm:text-base">
                  Your latest subscription payment failed, so your Pro access is now marked{' '}
                  <span className="font-semibold">past due</span>. Update your payment method to
                  keep premium features active
                  {paymentRetryDeadline ? ` before ${paymentRetryDeadline}` : ''}.
                </p>
              </div>
              <Link
                href="/dashboard/subscription"
                className="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700"
              >
                Update Billing
              </Link>
            </div>
          </section>
        )}

        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-36 w-36 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <LayoutDashboard className="h-3.5 w-3.5 text-primary" />
              Dashboard Overview
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Welcome back,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  {displayName}
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Here&apos;s a clear view of your receipt activity, spending trends, and the actions
                that matter most today.
              </p>
            </div>

            {hasReceiptLimit && entitlements.monthlyReceiptLimit !== null ? (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>
                  Billing period usage: {usedThisMonth} / {entitlements.monthlyReceiptLimit}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>Unlimited uploads on your current plan</span>
              </div>
            )}
          </div>
        </section>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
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
          <ReceiptList initialReceipts={receipts.slice(0, 5)} showHeader={false} embedded />
          {receipts.length > 5 && (
            <p className="mt-4 text-center text-sm text-muted-foreground sm:text-left">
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
                    className="flex flex-col items-center gap-3 rounded-lg bg-muted/50 p-3 text-center sm:flex-row sm:gap-4 sm:p-4 sm:text-left"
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
                <p className="mt-4 text-center text-sm text-muted-foreground sm:text-left">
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

        {AI_CHATBOTS_ENABLED && <DashboardAssistantChatbot userLabel={displayName} />}
      </div>
    </div>
  );
}

// /dashboard/subscription — billing and plan management.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import { resolveUserEntitlements } from '@/lib/billing/entitlements';
import { GRANTED_PRO_NOTE, hasStripeSubscription } from '@/lib/billing/stripe-subscription';
import CancelSubscriptionButton from '@/components/billing/CancelSubscriptionButton';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';

export const metadata: Metadata = {
  title: 'Subscription',
  description: 'Manage your billing plan and subscription.',
  openGraph: {
    title: 'Subscription',
    description: 'Manage your billing plan and subscription.',
  },
};

export default async function SubscriptionPage() {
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
      'plan_type, billing_state, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end'
    )
    .eq('id', user.id)
    .maybeSingle();

  const entitlements = await resolveUserEntitlements(user.id);
  const planType = profile?.plan_type ?? 'free';
  const billingState = profile?.billing_state ?? planType;
  const subscriptionStatus = profile?.subscription_status ?? 'active';
  const cancellationScheduled = profile?.subscription_cancel_at_period_end ?? false;
  const isPaidPlan = planType === 'pro' || planType === 'enterprise';
  const paysWithStripe = isPaidPlan && (await hasStripeSubscription(supabase, user.id));
  const periodEnd = profile?.subscription_current_period_end
    ? new Date(profile.subscription_current_period_end).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader title="Subscription" description="Manage your billing plan and usage limits." />

        {/* Current plan overview */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          <AnalyticsCard
            label="Current Plan"
            value={planType.charAt(0).toUpperCase() + planType.slice(1)}
          />
          <AnalyticsCard label="Status" value={subscriptionStatus} />
          <AnalyticsCard
            label="Receipt Limit"
            value={entitlements.monthlyReceiptLimit ?? 'Unlimited'}
            note="per billing period"
          />
        </div>

        {/* Plan details */}
        <SectionCard title="Plan Details">
          <div className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-medium text-foreground capitalize">{planType} Plan</p>
                {periodEnd && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Current period ends {periodEnd}
                  </p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                  {billingState === 'cancelled'
                    ? `Your ${planType} plan is scheduled to end on ${periodEnd ?? 'the current period end date'}.`
                    : isPaidPlan
                      ? 'Unlimited receipt uploads per month.'
                      : `Up to ${entitlements.monthlyReceiptLimit ?? 22} receipt uploads per billing period.`}
                </p>
              </div>
              {!isPaidPlan && PRO_CHECKOUT_ENABLED && (
                <Link
                  href="/pricing"
                  className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Upgrade to Pro
                </Link>
              )}
            </div>

            {isPaidPlan && !paysWithStripe && (
              <p className="rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                {GRANTED_PRO_NOTE}
              </p>
            )}

            {paysWithStripe && (
              <div className="rounded-lg border border-border bg-muted/40 p-4">
                <p className="text-sm font-medium text-foreground">Manage billing</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Schedule cancellation at period end and keep your premium access until the current
                  billing cycle finishes.
                </p>
                {cancellationScheduled ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    Cancellation scheduled. Your plan remains active until{' '}
                    {periodEnd ?? 'the end of the current period'}.
                  </div>
                ) : (
                  <div className="mt-3">
                    <CancelSubscriptionButton currentPeriodEndLabel={periodEnd} />
                  </div>
                )}
              </div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

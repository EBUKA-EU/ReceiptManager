// /dashboard/profile — profile management inside the dashboard shell.
// Mirrors the /profile page but lives within the sidebar layout.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import CancelSubscriptionButton from '@/components/billing/CancelSubscriptionButton';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { GRANTED_PRO_NOTE, hasStripeSubscription } from '@/lib/billing/stripe-subscription';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import AvatarUpload from '@/components/profile/AvatarUpload';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your account settings and profile.',
  openGraph: {
    title: 'Profile',
    description: 'Manage your account settings and profile.',
  },
};

type ProfilePageProps = {
  searchParams: Promise<{ view?: string }>;
};

export default async function DashboardProfilePage({ searchParams }: ProfilePageProps) {
  const { view } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const userRole = await resolveUserRole(supabase, user);

  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'full_name, avatar_url, plan_type, billing_state, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end'
    )
    .eq('id', user.id)
    .maybeSingle();

  const userFullName =
    profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '');
  const userInitials =
    userFullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part.charAt(0).toUpperCase())
      .join('') ||
    (user.email ?? '').slice(0, 2).toUpperCase() ||
    'U';

  const isAdmin = userRole === 'admin' || userRole === 'owner';
  const activeView = isAdmin && view === 'admin' ? 'admin' : 'user';
  const isAdminView = activeView === 'admin';
  const planType = profile?.plan_type ?? 'free';
  const billingState = profile?.billing_state ?? planType;
  const subscriptionStatus = profile?.subscription_status ?? 'active';
  const cancellationScheduled = profile?.subscription_cancel_at_period_end ?? false;
  const isPaidPlan = planType === 'pro' || planType === 'enterprise';
  const paysWithStripe = isPaidPlan && (await hasStripeSubscription(supabase, user.id));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader
          title="Account Settings"
          description={
            isAdminView
              ? 'Manage your personal profile and admin configuration.'
              : 'Manage your profile and preferences.'
          }
        />

        {/* Admin toggle */}
        {isAdmin && (
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
            <Link
              href="/dashboard/profile?view=user"
              className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                activeView === 'user'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-current={activeView === 'user' ? 'page' : undefined}
            >
              User Profile
            </Link>
            <Link
              href="/dashboard/profile?view=admin"
              className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                isAdminView
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-current={isAdminView ? 'page' : undefined}
            >
              Admin Settings
            </Link>
          </div>
        )}

        {isAdminView && (
          <SectionCard title="Admin Workspace">
            <p className="mb-4 text-sm text-muted-foreground">
              This view includes all regular profile settings plus admin-only tools.
            </p>
            <Link
              href="/admin/dashboard"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Open Admin Dashboard
            </Link>
          </SectionCard>
        )}

        {/* Profile Information */}
        <SectionCard title="Profile Information">
          <div className="space-y-6">
            {/* Avatar */}
            <AvatarUpload
              currentAvatarUrl={profile?.avatar_url ?? null}
              userInitials={userInitials}
            />
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-foreground">
                Full name
              </label>
              <input
                type="text"
                id="profile-name"
                defaultValue={profile?.full_name ?? ''}
                placeholder="Your full name"
                className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label htmlFor="profile-email" className="block text-sm font-medium text-foreground">
                Email address
              </label>
              <input
                type="email"
                id="profile-email"
                defaultValue={user.email ?? ''}
                readOnly
                className="mt-2 block w-full rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground focus:outline-none"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Email cannot be changed here. Contact support if needed.
              </p>
            </div>
            <button
              type="button"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Save changes
            </button>
          </div>
        </SectionCard>

        <SectionCard title="Subscription">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                {planType.charAt(0).toUpperCase() + planType.slice(1)} Plan
              </span>
              <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                {subscriptionStatus}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {billingState === 'cancelled'
                ? `Your ${planType} plan is scheduled to end at the current period close.`
                : isPaidPlan
                  ? `Your ${planType} subscription is currently ${subscriptionStatus}.`
                  : PRO_CHECKOUT_ENABLED
                    ? 'You are currently on the Free plan. Upgrade to unlock premium features.'
                    : 'You are currently on the Free plan. The Pro plan is coming soon.'}
            </p>
            {profile?.subscription_current_period_end && (
              <p className="text-xs text-muted-foreground">
                Current billing period ends on{' '}
                {new Date(profile.subscription_current_period_end).toLocaleDateString()}.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {(isPaidPlan || PRO_CHECKOUT_ENABLED) && (
                <Link
                  href={isPaidPlan ? '/dashboard/subscription' : '/pricing'}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  {isPaidPlan ? 'Manage Plan' : 'Upgrade to Pro'}
                </Link>
              )}
              {paysWithStripe && !cancellationScheduled && (
                <CancelSubscriptionButton
                  currentPeriodEndLabel={
                    profile?.subscription_current_period_end
                      ? new Date(profile.subscription_current_period_end).toLocaleDateString()
                      : null
                  }
                />
              )}
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

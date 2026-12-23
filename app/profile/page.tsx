// User profile page (protected).

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import CancelSubscriptionButton from '@/components/billing/CancelSubscriptionButton';
import { resolveUserRole } from '@/lib/supabase/roles';
import CriticalAccountActions from '@/components/profile/CriticalAccountActions';
import AvatarUpload from '@/components/profile/AvatarUpload';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { GRANTED_PRO_NOTE, hasStripeSubscription } from '@/lib/billing/stripe-subscription';

export const metadata: Metadata = {
  title: 'My Profile',
  description: 'View your account details, subscription status, and manage your profile.',
  openGraph: {
    title: 'My Profile',
    description: 'View your account details, subscription status, and manage your profile.',
  },
};

type ProfilePageProps = {
  // Query string controls which profile view is active for admins.
  searchParams: Promise<{
    view?: string;
  }>;
};

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  // Read the server-side query parameter (?view=user|admin).
  const { view } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Use shared role resolver to keep role checks consistent across server code.
  const userRole = await resolveUserRole(supabase, user);
  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'full_name, avatar_url, plan_type, billing_state, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end'
    )
    .eq('id', user.id)
    .maybeSingle();

  // Derive role capabilities and selected view.
  const isAdmin = userRole === 'admin';
  // Non-admin users are forced into the user view even if they try ?view=admin.
  const activeView = isAdmin && view === 'admin' ? 'admin' : 'user';
  const isAdminView = activeView === 'admin';
  const planType = profile?.plan_type ?? 'free';
  const billingState = profile?.billing_state ?? planType;
  const subscriptionStatus = profile?.subscription_status ?? 'active';
  const cancellationScheduled = profile?.subscription_cancel_at_period_end ?? false;
  const isPaidPlan = planType === 'pro' || planType === 'enterprise';
  const paysWithStripe = isPaidPlan && (await hasStripeSubscription(supabase, user.id));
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

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Account Settings</h1>
        <p className="mt-2 text-muted-foreground">
          {isAdminView
            ? 'Manage your personal profile and admin configuration in one place.'
            : 'Manage your profile and preferences.'}
        </p>

        {/* Admin-only toggle keeps both profile modes in one page experience. */}
        {isAdmin && (
          <div className="mt-6 inline-flex rounded-lg border border-border bg-muted/40 p-1">
            <Link
              href="/profile?view=user"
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
              href="/profile?view=admin"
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

        {/* Admin mode summary + quick jump to full admin dashboard. */}
        {isAdminView && (
          <section className="mt-8 rounded-xl border border-border bg-background p-6">
            <h2 className="text-xl font-semibold text-foreground">Admin Workspace</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This view includes all regular profile settings plus additional admin-only tools.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/admin/dashboard"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Open Admin Dashboard
              </Link>
            </div>
          </section>
        )}

        {/* --- Profile Information --- */}
        {/* STUDENT: Wire this form to your database to load and save user data */}
        <section className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">Profile Information</h2>
          <div className="mt-6 space-y-6">
            {/* Avatar */}
            <AvatarUpload
              currentAvatarUrl={profile?.avatar_url ?? null}
              userInitials={userInitials}
            />

            {/* Name */}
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

            {/* Email */}
            <div>
              <label htmlFor="profile-email" className="block text-sm font-medium text-foreground">
                Email address
              </label>
              <input
                type="email"
                id="profile-email"
                defaultValue={user.email ?? ''}
                placeholder="[User's Email]"
                className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* STUDENT: Implement the save functionality */}
            <button
              type="button"
              className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Save Changes
            </button>
          </div>
        </section>

        {/* Admin mode extends the base profile with additional admin-specific controls. */}
        {isAdminView && (
          <section className="mt-8 rounded-xl border border-border bg-background p-6">
            <h2 className="text-xl font-semibold text-foreground">Admin Settings</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Configure additional settings that apply to your admin role.
            </p>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="admin-alert-email"
                  className="block text-sm font-medium text-foreground"
                >
                  Incident alert email
                </label>
                <input
                  type="email"
                  id="admin-alert-email"
                  defaultValue={user.email ?? ''}
                  className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="alerts@company.com"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-default-view"
                  className="block text-sm font-medium text-foreground"
                >
                  Default admin landing page
                </label>
                <select
                  id="admin-default-view"
                  defaultValue="dashboard"
                  className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="dashboard">Admin Dashboard</option>
                  <option value="users">Users</option>
                  <option value="reports">Reports</option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Save Admin Settings
              </button>
              <p className="text-xs text-muted-foreground">
                Placeholder controls for now. You can wire these fields to `profiles` or a dedicated
                `admin_settings` table.
              </p>
            </div>
          </section>
        )}

        {/* --- Subscription Status --- */}
        {/* STUDENT: Replace this with real subscription data from your database.
            See /docs/payments.md for implementing the freemium model. */}
        <section className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">Subscription</h2>
          <div className="mt-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                {planType.charAt(0).toUpperCase() + planType.slice(1)} Plan
              </span>
              <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                {subscriptionStatus}
              </span>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              {billingState === 'cancelled'
                ? `Your ${planType} subscription has been cancelled and is currently ${subscriptionStatus}.`
                : isPaidPlan
                  ? `Your ${planType} subscription is currently ${subscriptionStatus}.`
                  : PRO_CHECKOUT_ENABLED
                    ? 'You are currently on the Free plan. Upgrade to unlock premium features.'
                    : 'You are currently on the Free plan. The Pro plan is coming soon.'}
            </p>
            {profile?.subscription_current_period_end && (
              <p className="mt-2 text-xs text-muted-foreground">
                Current billing period ends on{' '}
                {new Date(profile.subscription_current_period_end).toLocaleDateString()}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {(isPaidPlan || PRO_CHECKOUT_ENABLED) && (
                <Link
                  href={isPaidPlan ? '/dashboard/subscription' : '/pricing'}
                  className="inline-block rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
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
        </section>

        <CriticalAccountActions userEmail={user.email ?? ''} />
      </div>
    </div>
  );
}

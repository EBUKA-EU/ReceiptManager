// User profile page (protected).

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your account settings and profile.',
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

  // Primary role source is auth metadata.
  let userRole = user.app_metadata?.role;

  // Fallback to profiles table if role is missing in the auth payload.
  if (typeof userRole !== 'string') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    userRole = profile?.role;
  }

  // Derive role capabilities and selected view.
  const isAdmin = userRole === 'admin';
  // Non-admin users are forced into the user view even if they try ?view=admin.
  const activeView = isAdmin && view === 'admin' ? 'admin' : 'user';
  const isAdminView = activeView === 'admin';

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold text-foreground">Account Settings</h1>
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
            {/* Avatar Placeholder */}
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-2xl">
                👤
              </div>
              <button
                type="button"
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Change avatar
              </button>
            </div>

            {/* Name */}
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-foreground">
                Full name
              </label>
              <input
                type="text"
                id="profile-name"
                defaultValue=""
                placeholder="[User's Name]"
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
                Free Plan
              </span>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              You are currently on the Free plan. Upgrade to unlock premium features.
            </p>
            <Link
              href="/pricing"
              className="mt-4 inline-block rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Upgrade to Pro
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

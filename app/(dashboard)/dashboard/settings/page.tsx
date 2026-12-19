// /dashboard/settings — application preferences.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ThemeToggle from '@/components/theme/ThemeToggle';
import CriticalAccountActions from '@/components/profile/CriticalAccountActions';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Manage your application preferences.',
  openGraph: {
    title: 'Settings',
    description: 'Manage your application preferences.',
  },
};

export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('plan_type, subscription_status')
    .eq('id', user.id)
    .maybeSingle();

  const isPaidPlan = profile?.plan_type === 'pro' || profile?.plan_type === 'enterprise';

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader title="Settings" description="Manage your application preferences." />

        <SectionCard title="Appearance">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <p className="text-sm text-muted-foreground">Switch between light and dark theme.</p>
            <ThemeToggle />
          </div>
        </SectionCard>

        <SectionCard title="Notifications">
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-medium text-foreground">Billing alerts</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Payment failures, cancellation status, and plan changes are shown automatically in
                  your dashboard and billing page.
                </p>
              </div>
              <div className="mt-3">
                <Link
                  href="/dashboard/subscription"
                  className="inline-flex items-center rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Open billing settings
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-medium text-foreground">Usage updates</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Receipt usage warnings and recent activity are generated from your live account
                  data. There is no separate notification toggle to configure here.
                </p>
              </div>
              <div className="mt-3">
                <Link
                  href="/dashboard/activity"
                  className="inline-flex items-center rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  View recent activity
                </Link>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Current plan:{' '}
              <span className="font-medium capitalize text-foreground">
                {profile?.plan_type ?? 'free'}
              </span>
              {' · '}
              Subscription status:{' '}
              <span className="font-medium text-foreground">
                {profile?.subscription_status ?? 'active'}
              </span>
              {!isPaidPlan && PRO_CHECKOUT_ENABLED
                ? ' · Upgrade to receive billing-related plan management alerts.'
                : ''}
            </p>
          </div>
        </SectionCard>

        <SectionCard title="Data Export">
          <p className="mb-4 text-sm text-muted-foreground">
            Download all your receipt data as a CSV file.
          </p>
          {/* A plain link: the browser downloads the file the route returns. */}
          <a
            href="/api/account/export"
            download
            className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Export receipts as CSV
          </a>
        </SectionCard>

        <SectionCard title="Danger Zone">
          <CriticalAccountActions userEmail={user.email ?? ''} />
        </SectionCard>
      </div>
    </div>
  );
}

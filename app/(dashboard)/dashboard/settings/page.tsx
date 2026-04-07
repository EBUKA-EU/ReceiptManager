// /dashboard/settings — application preferences.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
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
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Email notifications</p>
                <p className="text-xs text-muted-foreground">Receive updates about your account</p>
              </div>
              <label>
                <span className="sr-only">Email notifications</span>
                <input type="checkbox" className="rounded" defaultChecked />
              </label>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Usage limit warnings</p>
                <p className="text-xs text-muted-foreground">
                  Alert when approaching monthly receipt limit
                </p>
              </div>
              <label>
                <span className="sr-only">Usage limit warnings</span>
                <input type="checkbox" className="rounded" defaultChecked />
              </label>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Data Export">
          <p className="mb-4 text-sm text-muted-foreground">
            Download all your receipt data as a CSV file.
          </p>
          <button
            type="button"
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Export receipts as CSV
          </button>
        </SectionCard>

        <SectionCard title="Danger Zone">
          <CriticalAccountActions userEmail={user.email ?? ''} />
        </SectionCard>
      </div>
    </div>
  );
}

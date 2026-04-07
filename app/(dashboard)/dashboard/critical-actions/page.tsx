// /dashboard/critical-actions — account deletion and irreversible operations.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import CriticalAccountActions from '@/components/profile/CriticalAccountActions';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Critical Actions',
  description: 'Irreversible account operations including account deletion.',
  openGraph: {
    title: 'Critical Actions',
    description: 'Irreversible account operations including account deletion.',
  },
};

export default async function CriticalActionsPage() {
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
        <PageHeader
          title="Critical Actions"
          description="These actions are irreversible. Please proceed with caution."
        />

        <SectionCard title="Danger Zone" accent>
          <p className="mb-6 text-sm text-muted-foreground">
            Permanently delete your account and all associated data. This action cannot be undone.
            You will need to re-enter your password to confirm.
          </p>
          <CriticalAccountActions userEmail={user.email ?? ''} />
        </SectionCard>
      </div>
    </div>
  );
}

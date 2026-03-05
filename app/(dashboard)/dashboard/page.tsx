// Main authenticated dashboard page.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptCreateForm from '@/components/receipts/ReceiptCreateForm';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your personal dashboard.',
};

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* --- Header --- */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="mt-2 text-muted-foreground">
            Welcome back, {user.email}. Here&apos;s an overview of your account.
          </p>
        </div>

        {/* --- Stat Cards --- */}
        {/* STUDENT: Replace these with real data from your database */}
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 1]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 2]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 3]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">[Stat Label 4]</p>
            <p className="mt-2 text-3xl font-bold text-foreground">0</p>
          </div>
        </div>

        {/* --- Main Content Area --- */}
        <ReceiptCreateForm />

        {/* --- Main Content Area --- */}
        <div className="mt-8 rounded-xl border border-border bg-background p-8">
          <h2 className="text-xl font-semibold text-foreground">[Dashboard Content]</h2>
          <p className="mt-4 text-muted-foreground">
            This is where your main dashboard content will go. You might include:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-sm text-muted-foreground">
            <li>Recent activity feed</li>
            <li>Data tables or lists</li>
            <li>Charts and visualizations</li>
            <li>Quick action buttons</li>
            <li>Notifications or alerts</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

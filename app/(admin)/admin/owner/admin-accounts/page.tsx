// /admin/owner/admin-accounts — view all privileged accounts.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';

export const metadata: Metadata = {
  title: 'Admin Accounts — Owner',
  description: 'View all privileged accounts on the platform.',
};

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default async function AdminAccountsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/owner/admin-accounts');

  const userRole = await resolveUserRole(supabase, user);
  if (userRole !== 'owner') redirect('/dashboard');

  const db = createServiceRoleClient();

  const [{ data: admins }, { data: owners }] = await Promise.all([
    db
      .from('profiles')
      .select('id, full_name, role, created_at')
      .eq('role', 'admin')
      .order('created_at', { ascending: false }),
    db
      .from('profiles')
      .select('id, full_name, role, created_at')
      .eq('role', 'owner')
      .order('created_at', { ascending: false }),
  ]);

  const allPrivilegedUsers = [...(owners ?? []), ...(admins ?? [])];

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Admin Accounts"
          description="All users with elevated privileges (admin or owner role)."
        />

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <AnalyticsCard label="Admin Accounts" value={admins?.length ?? 0} />
          <AnalyticsCard label="Owner Accounts" value={owners?.length ?? 0} />
        </div>

        <SectionCard title="Privileged Accounts">
          {allPrivilegedUsers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Role</th>
                    <th className="pb-3 font-medium text-muted-foreground">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {allPrivilegedUsers.map(
                    (profile: {
                      id: string;
                      full_name: string | null;
                      role: string | null;
                      created_at: string;
                    }) => (
                      <tr key={profile.id} className="border-b border-border last:border-0">
                        <td className="py-3 text-foreground">
                          {profile.full_name?.trim() || 'Unnamed user'}
                        </td>
                        <td className="py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${
                              profile.role === 'owner'
                                ? 'bg-amber-500/10 text-amber-600'
                                : 'bg-primary/10 text-primary'
                            }`}
                          >
                            {profile.role}
                          </span>
                        </td>
                        <td className="py-3 text-muted-foreground">
                          {formatDateTime(profile.created_at)}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message="No privileged accounts found." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

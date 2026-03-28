// /admin/owner/role-management — grant and revoke admin roles.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Role Management — Owner',
  description: 'Grant or revoke admin privileges for existing users.',
};

export default async function RoleManagementPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/owner/role-management');

  const userRole = await resolveUserRole(supabase, user);
  if (userRole !== 'owner') redirect('/dashboard');

  const db = createServiceRoleClient();
  const { data: allUsers } = await db
    .from('profiles')
    .select('id, full_name, role, created_at, updated_at')
    .order('created_at', { ascending: false });
  const { data: authUsersData } = await db.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  const emailByUserId: Record<string, string> = {};
  for (const authUser of authUsersData?.users ?? []) {
    emailByUserId[authUser.id] = authUser.email ?? '';
  }

  const managedUsers: ManagedUser[] = (allUsers ?? []).map(
    (u: {
      id: string;
      full_name: string | null;
      role: string | null;
      created_at: string;
      updated_at: string;
    }) => ({
      id: u.id,
      full_name: u.full_name,
      email: emailByUserId[u.id] ?? '',
      role: u.role,
      created_at: u.created_at,
      updated_at: u.updated_at,
    })
  );

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Role Management"
          description="Grant or revoke admin privileges. Edit any user profile on the platform."
        />
        <SectionCard
          title="All Users"
          description="Owners can promote any user to admin and demote any admin back to user."
          accent
        >
          <UserManagementList initialUsers={managedUsers} enableRoleActions />
        </SectionCard>
      </div>
    </div>
  );
}

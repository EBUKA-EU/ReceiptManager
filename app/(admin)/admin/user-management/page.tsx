import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'User Management — Admin',
  description: 'Manage user profiles and roles.',
};

export default async function AdminUserManagementPage() {
  const supabase = await createServerSupabaseClient();
  const adminClient = createServiceRoleClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/user-management');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(userRole)) {
    redirect('/dashboard');
  }

  let query = supabase
    .from('profiles')
    .select('id, full_name, role, created_at, updated_at')
    .order('created_at', { ascending: false });

  if (userRole === 'admin') {
    query = query.not('role', 'in', '("admin","owner")');
  }

  const { data: users } = await query;
  const { data: authUsersData } = await adminClient.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  const emailByUserId: Record<string, string> = {};
  for (const authUser of authUsersData?.users ?? []) {
    emailByUserId[authUser.id] = authUser.email ?? '';
  }

  const managedUsers: ManagedUser[] = (users ?? []).map((profile) => ({
    id: profile.id,
    full_name: profile.full_name,
    email: emailByUserId[profile.id] ?? '',
    role: profile.role,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  }));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="User Management"
          description={
            userRole === 'owner'
              ? 'View user names and emails and edit profile details.'
              : 'View non-admin users and edit profile details.'
          }
        />
        <SectionCard title="Manage Users">
          <UserManagementList initialUsers={managedUsers} />
        </SectionCard>
      </div>
    </div>
  );
}

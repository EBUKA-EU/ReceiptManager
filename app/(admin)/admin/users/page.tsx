import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import UsersTable, { type UserTableRow } from '@/components/admin/UsersTable';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Users — Admin',
  description: 'Browse all users and account activity metadata.',
};

export default async function AdminUsersPage() {
  const supabase = await createServerSupabaseClient();
  const adminClient = createServiceRoleClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/users');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(userRole)) {
    redirect('/dashboard');
  }

  // Admin sees non-admin users; owner sees all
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

  // Fetch receipt counts per user
  const { data: receiptCounts } = await supabase.from('receipts').select('user_id');

  const emailByUserId: Record<string, string> = {};
  for (const authUser of authUsersData?.users ?? []) {
    emailByUserId[authUser.id] = authUser.email ?? '';
  }

  const receiptCountByUser: Record<string, number> = {};
  for (const row of receiptCounts ?? []) {
    receiptCountByUser[row.user_id] = (receiptCountByUser[row.user_id] ?? 0) + 1;
  }

  const tableUsers: UserTableRow[] = (users ?? []).map((u) => ({
    id: u.id,
    full_name: u.full_name,
    email: emailByUserId[u.id] ?? '',
    role: u.role,
    receipt_count: receiptCountByUser[u.id] ?? 0,
    created_at: u.created_at,
  }));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Users"
          description={
            userRole === 'owner'
              ? 'Browse all users with email, role, receipt count, and join date.'
              : 'Browse non-admin users with email, receipt count, and join date.'
          }
        />
        <SectionCard title="Users">
          <UsersTable users={tableUsers} />
        </SectionCard>
      </div>
    </div>
  );
}

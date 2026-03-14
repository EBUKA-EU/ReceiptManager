import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';

export const metadata: Metadata = {
  title: 'User Management — Admin',
  description: 'Manage user profiles and roles.',
};

export default async function AdminUsersPage() {
  const supabase = await createServerSupabaseClient();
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

  const managedUsers: ManagedUser[] = (users ?? []).map((u) => ({
    id: u.id,
    full_name: u.full_name,
    role: u.role,
    created_at: u.created_at,
    updated_at: u.updated_at,
  }));

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">User Management</h1>
            <p className="mt-2 text-muted-foreground">
              {userRole === 'owner'
                ? 'Manage all user profiles and admin roles.'
                : 'View and edit non-admin user profiles.'}
            </p>
          </div>
          <Link
            href="/admin/dashboard"
            className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/80"
          >
            &larr; Back to Dashboard
          </Link>
          {userRole === 'owner' && (
            <Link
              href="/owner/dashboard"
              className="rounded-lg border border-primary bg-background px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              Owner Dashboard
            </Link>
          )}
        </div>

        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <UserManagementList
            initialUsers={managedUsers}
            actorRole={userRole as 'admin' | 'owner'}
          />
        </div>
      </div>
    </div>
  );
}

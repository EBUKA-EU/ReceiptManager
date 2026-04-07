import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FilePenLine, Sparkles, UsersRound } from 'lucide-react';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'User Management — Admin',
  description: 'Manage user profiles and roles.',
  openGraph: {
    title: 'User Management — Admin',
    description: 'Manage user profiles and roles.',
  },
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

  const contactableProfilesCount = managedUsers.filter((profile) => Boolean(profile.email)).length;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <FilePenLine className="h-3.5 w-3.5 text-primary" />
              User Management
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Profile edits and role-safe updates,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  in one review-friendly workspace.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                {userRole === 'owner'
                  ? 'Review names, emails, and privileged accounts, then update profile details without leaving the admin flow.'
                  : 'Review non-admin users, verify contact details, and make profile edits from one focused queue.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <UsersRound className="h-4 w-4 text-primary" />
                <span>{managedUsers.length} visible profiles</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{contactableProfilesCount} profiles with email on file</span>
              </div>
            </div>
          </div>
        </section>

        <SectionCard title="Manage Users">
          <UserManagementList initialUsers={managedUsers} />
        </SectionCard>
      </div>
    </div>
  );
}

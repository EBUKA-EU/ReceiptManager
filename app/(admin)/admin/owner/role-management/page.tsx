// /admin/owner/role-management — grant and revoke admin roles.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShieldCheck, Sparkles, UserCog } from 'lucide-react';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Role Management — Owner',
  description: 'Grant or revoke admin privileges for existing users.',
  openGraph: {
    title: 'Role Management — Owner',
    description: 'Grant or revoke admin privileges for existing users.',
  },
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
  const { data: subscriptions } = await db
    .from('subscriptions')
    .select('user_id, plan_type, status, stripe_subscription_id');
  const planByUserId: Record<string, { plan: 'free' | 'pro'; paysWithStripe: boolean }> = {};
  for (const subscription of subscriptions ?? []) {
    const hasPro =
      subscription.plan_type !== 'free' &&
      (subscription.status === 'active' || subscription.status === 'trialing');
    planByUserId[subscription.user_id] = {
      plan: hasPro ? 'pro' : 'free',
      paysWithStripe: Boolean(subscription.stripe_subscription_id),
    };
  }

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
      plan: planByUserId[u.id]?.plan ?? 'free',
      paysWithStripe: planByUserId[u.id]?.paysWithStripe ?? false,
    })
  );

  const adminCount = managedUsers.filter((managedUser) => managedUser.role === 'admin').length;
  const ownerCount = managedUsers.filter((managedUser) => managedUser.role === 'owner').length;
  const promotableCount = managedUsers.filter((managedUser) => managedUser.role === 'user').length;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <UserCog className="h-3.5 w-3.5 text-primary" />
              Owner Role Management
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Grant access deliberately,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  and review every privilege change clearly.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Promote trusted users, demote admins when responsibilities change, and keep
                ownership-level visibility over who can manage the platform.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>{adminCount + ownerCount} elevated accounts</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{promotableCount} users eligible for admin</span>
              </div>
            </div>
          </div>
        </section>

        <SectionCard
          title="All Users"
          description="Owners can promote any user to admin and demote any admin back to user, and give Pro to testers without Stripe."
          accent
        >
          <UserManagementList initialUsers={managedUsers} enableRoleActions enablePlanActions />
        </SectionCard>
      </div>
    </div>
  );
}

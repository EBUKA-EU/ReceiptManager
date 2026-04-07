import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReceiptText, Sparkles, UsersRound } from 'lucide-react';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import UsersTable, { type UserTableRow } from '@/components/admin/UsersTable';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Users — Admin',
  description: 'Browse all users and account activity metadata.',
  openGraph: {
    title: 'Users — Admin',
    description: 'Browse all users and account activity metadata.',
  },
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
    .select('id, full_name, role, plan_type, created_at, updated_at')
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
    plan_type: u.plan_type,
    receipt_count: receiptCountByUser[u.id] ?? 0,
    created_at: u.created_at,
  }));

  const paidPlanCount = tableUsers.filter((entry) => entry.plan_type !== 'free').length;
  const totalReceiptCount = tableUsers.reduce((sum, entry) => sum + entry.receipt_count, 0);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <UsersRound className="h-3.5 w-3.5 text-primary" />
              Admin Users
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                See the full account roster,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  without losing the billing story.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                {userRole === 'owner'
                  ? 'Track account roles, plan mix, receipt activity, and sign-up timing across every user on the platform.'
                  : 'Track customer accounts, plan adoption, and receipt activity from one cleaner directory view.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <UsersRound className="h-4 w-4 text-primary" />
                <span>{tableUsers.length} accounts in view</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{paidPlanCount} paid plans</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ReceiptText className="h-4 w-4 text-primary" />
                <span>{totalReceiptCount} receipts logged</span>
              </div>
            </div>
          </div>
        </section>

        <SectionCard
          title="User Directory"
          description={`${tableUsers.length} account${tableUsers.length !== 1 ? 's' : ''} in this view${userRole === 'owner' ? ', including privileged roles' : ''}.`}
        >
          <UsersTable users={tableUsers} />
        </SectionCard>
      </div>
    </div>
  );
}

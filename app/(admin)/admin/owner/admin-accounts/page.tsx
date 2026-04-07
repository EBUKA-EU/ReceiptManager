// /admin/owner/admin-accounts — view all privileged accounts.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Crown, Mail, ShieldCheck, UserRound, UsersRound } from 'lucide-react';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Admin Accounts — Owner',
  description: 'View all privileged accounts on the platform.',
  openGraph: {
    title: 'Admin Accounts — Owner',
    description: 'View all privileged accounts on the platform.',
  },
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

  const [{ data: admins }, { data: owners }, { data: authUsersData }] = await Promise.all([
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
    db.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    }),
  ]);

  const emailByUserId: Record<string, string> = {};
  for (const authUser of authUsersData?.users ?? []) {
    emailByUserId[authUser.id] = authUser.email ?? '';
  }

  const allPrivilegedUsers = [...(owners ?? []), ...(admins ?? [])];

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Privileged Accounts
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Review every elevated account,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  with ownership context attached.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Keep admins and owners visible in one place so access reviews, audits, and staffing
                changes are easier to handle across mobile and desktop.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <UsersRound className="h-4 w-4 text-primary" />
                <span>{allPrivilegedUsers.length} privileged accounts</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Crown className="h-4 w-4 text-primary" />
                <span>{owners?.length ?? 0} owners</span>
              </div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <AnalyticsCard label="Admin Accounts" value={admins?.length ?? 0} />
          <AnalyticsCard label="Owner Accounts" value={owners?.length ?? 0} />
        </div>

        <SectionCard
          title="Privileged Accounts"
          description="Owners and admins are listed together here for fast access reviews."
        >
          {allPrivilegedUsers.length > 0 ? (
            <div className="space-y-3">
              <div className="hidden md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(140px,0.9fr)_minmax(180px,1fr)] md:items-center md:gap-4 rounded-2xl border border-border bg-muted/30 px-5 py-4 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                <span className="ml-[20px] font-semibold">Account</span>
                <span className="font-bold">Role</span>
                <span className="mr-[40px] text-right font-semibold justify-self-end">Joined</span>
              </div>

              {allPrivilegedUsers.map(
                (profile: {
                  id: string;
                  full_name: string | null;
                  role: string | null;
                  created_at: string;
                }) => (
                  <article
                    key={profile.id}
                    className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 shadow-sm md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(140px,0.9fr)_minmax(180px,1fr)] md:items-center md:gap-4 md:px-5 md:py-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-sm font-semibold text-primary ring-1 ring-primary/15">
                          {(profile.full_name?.trim() || 'Unnamed user')
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part) => part.charAt(0).toUpperCase())
                            .join('') || 'U'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-semibold text-foreground">
                            {profile.full_name?.trim() || 'Unnamed user'}
                          </p>
                          <div className="mt-2 flex w-full min-w-0 items-start gap-2 text-sm text-muted-foreground">
                            <Mail className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 break-all">
                              {emailByUserId[profile.id] || 'No email found'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 md:mt-0 md:justify-self-start">
                      <Badge
                        variant="outline"
                        className={cn(
                          'capitalize',
                          profile.role === 'owner'
                            ? 'border-amber-500/20 bg-amber-500/10 text-amber-700'
                            : 'border-primary/20 bg-primary/10 text-primary'
                        )}
                      >
                        {profile.role}
                      </Badge>
                    </div>

                    <div className="mt-3 inline-flex items-center gap-2 text-sm text-muted-foreground md:mt-0 md:justify-self-end">
                      <UserRound className="h-4 w-4" />
                      <span>{formatDateTime(profile.created_at)}</span>
                    </div>
                  </article>
                )
              )}
            </div>
          ) : (
            <EmptyState message="No privileged accounts found." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

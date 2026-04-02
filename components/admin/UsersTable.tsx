import { CalendarDays, Mail, ReceiptText } from 'lucide-react';
import type { AppRole, PlanType } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

export type UserTableRow = {
  id: string;
  full_name: string | null;
  email: string;
  role: AppRole;
  plan_type: PlanType;
  receipt_count: number;
  created_at: string;
};

type Props = {
  users: UserTableRow[];
};

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getRoleBadgeClass(role: AppRole) {
  if (role === 'owner') return 'bg-yellow-500/10 text-yellow-600';
  if (role === 'admin') return 'bg-primary/10 text-primary';
  return 'bg-muted text-muted-foreground';
}

function getPlanBadgeClass(planType: PlanType) {
  if (planType === 'enterprise') return 'bg-amber-500/10 text-amber-600';
  if (planType === 'pro') return 'bg-emerald-500/10 text-emerald-600';
  return 'bg-muted text-muted-foreground';
}

export default function UsersTable({ users }: Props) {
  if (users.length === 0) {
    return <p className="text-sm text-muted-foreground">No users found.</p>;
  }

  return (
    <>
      <div className="space-y-4 md:hidden">
        {users.map((user) => {
          const displayName = user.full_name?.trim() || 'Unnamed user';
          const initials = displayName
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part.charAt(0).toUpperCase())
            .join('');

          return (
            <article
              key={user.id}
              className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-5 text-center shadow-sm"
            >
              <div className="flex flex-col items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-sm font-semibold text-primary ring-1 ring-primary/15">
                  {initials || 'U'}
                </div>

                <div>
                  <p className="text-lg font-semibold text-foreground">{displayName}</p>
                  <div className="mt-2 inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <Mail className="h-4 w-4" />
                    <span className="truncate">{user.email}</span>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-2 text-xs">
                  <span
                    className={cn(
                      'inline-flex rounded-full px-3 py-1 font-medium capitalize',
                      getRoleBadgeClass(user.role)
                    )}
                  >
                    {user.role}
                  </span>
                  <span
                    className={cn(
                      'inline-flex rounded-full px-3 py-1 font-medium capitalize',
                      getPlanBadgeClass(user.plan_type)
                    )}
                  >
                    {user.plan_type}
                  </span>
                </div>

                <div className="grid w-full grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-border bg-background/80 p-3">
                    <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      <ReceiptText className="h-3.5 w-3.5" />
                      Receipts
                    </div>
                    <p className="mt-2 text-lg font-semibold text-foreground">
                      {user.receipt_count}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border bg-background/80 p-3">
                    <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Joined
                    </div>
                    <p className="mt-2 text-sm font-medium text-foreground">
                      {formatDate(user.created_at)}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-3xl border border-border bg-background shadow-sm md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="px-4 py-4 font-medium text-muted-foreground">Name</th>
              <th className="px-4 py-4 font-medium text-muted-foreground">Email</th>
              <th className="px-4 py-4 font-medium text-muted-foreground">Role</th>
              <th className="px-4 py-4 font-medium text-muted-foreground">Plan</th>
              <th className="px-4 py-4 font-medium text-muted-foreground">Receipts</th>
              <th className="px-4 py-4 font-medium text-muted-foreground">Joined</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b border-border last:border-0">
                <td className="px-4 py-4 text-foreground">
                  {user.full_name?.trim() || 'Unnamed user'}
                </td>
                <td className="px-4 py-4 text-muted-foreground">{user.email}</td>
                <td className="px-4 py-4">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium capitalize',
                      getRoleBadgeClass(user.role)
                    )}
                  >
                    {user.role}
                  </span>
                </td>
                <td className="px-4 py-4">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium capitalize',
                      getPlanBadgeClass(user.plan_type)
                    )}
                  >
                    {user.plan_type}
                  </span>
                </td>
                <td className="px-4 py-4 text-muted-foreground">{user.receipt_count}</td>
                <td className="px-4 py-4 text-muted-foreground">{formatDate(user.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

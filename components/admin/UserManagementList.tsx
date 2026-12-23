'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Mail, PencilLine, ShieldCheck, UserRound, UsersRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ManagedUser = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  created_at: string;
  updated_at: string;
  /** Current plan, shown with the plan actions. */
  plan?: 'free' | 'pro';
  /** True when the plan is paid through Stripe, so it can't be changed here. */
  paysWithStripe?: boolean;
};

type Props = {
  initialUsers: ManagedUser[];
  enableRoleActions?: boolean;
  /** Owner only: grant or remove Pro without Stripe. */
  enablePlanActions?: boolean;
};

function getInitials(name: string | null) {
  const value = name?.trim();
  if (!value) return 'U';
  const initials = value
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return initials || 'U';
}

function getRoleClasses(role: string) {
  if (role === 'owner') return 'border-amber-500/20 bg-amber-500/10 text-amber-700';
  if (role === 'admin') return 'border-primary/20 bg-primary/10 text-primary';
  return 'border-border bg-muted text-muted-foreground';
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function UserManagementList({
  initialUsers,
  enableRoleActions = false,
  enablePlanActions = false,
}: Props) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState('');

  // Role modal state (owner only)
  const [roleTarget, setRoleTarget] = useState<ManagedUser | null>(null);

  // Plan modal state (owner only)
  const [planTarget, setPlanTarget] = useState<ManagedUser | null>(null);

  const totalAdmins = users.filter((user) => user.role === 'admin').length;
  const totalOwners = users.filter((user) => user.role === 'owner').length;
  const totalStandardUsers = users.filter((user) => user.role === 'user').length;

  async function handleEditSave() {
    if (!editTarget || !editName.trim()) return;

    setActionLoading(editTarget.id);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: editName.trim() }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to update user.');
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === editTarget.id ? { ...u, full_name: editName.trim() } : u))
      );
      setEditTarget(null);
      setEditName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRoleChange(userId: string, action: 'grant' | 'revoke') {
    setActionLoading(userId);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, role: 'admin' }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to update role.');
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, role: action === 'grant' ? 'admin' : 'user' } : u
        )
      );
      setRoleTarget(null);

      // Refresh server-rendered owner dashboard sections so users move between
      // admin/user groupings immediately without requiring a manual page reload.
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handlePlanChange(userId: string, action: 'grant' | 'revoke') {
    setActionLoading(userId);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/users/${userId}/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to change the plan.');
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, plan: action === 'grant' ? 'pro' : 'free' } : u))
      );
      setPlanTarget(null);
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to change the plan.');
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <UsersRound className="h-3.5 w-3.5 text-primary" />
            Visible Accounts
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{users.length}</p>
        </div>
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Elevated Access
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{totalAdmins + totalOwners}</p>
        </div>
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <UserRound className="h-3.5 w-3.5 text-primary" />
            Standard Users
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{totalStandardUsers}</p>
        </div>
      </div>

      {/* Error display */}
      {actionError && (
        <div className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-border bg-background/95 p-3 shadow-sm sm:p-4">
        <div
          className={cn(
            'hidden items-center gap-4 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground md:grid',
            enableRoleActions
              ? 'md:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_auto_minmax(180px,auto)]'
              : 'md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(180px,auto)]'
          )}
        >
          <span>Account</span>
          <span>Contact</span>
          {enableRoleActions && <span>Role</span>}
          <span className="md:text-right">Actions</span>
        </div>

        <div className="mt-3 space-y-3">
          {users.length > 0 ? (
            users.map((profile) => {
              const displayName = profile.full_name?.trim() || 'Unnamed user';

              return (
                <article
                  key={profile.id}
                  className={cn(
                    'rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 shadow-sm',
                    'md:grid md:items-center md:gap-4 md:px-5 md:py-4',
                    enableRoleActions
                      ? 'md:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_auto_minmax(180px,auto)]'
                      : 'md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(180px,auto)]'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-sm font-semibold text-primary ring-1 ring-primary/15">
                      {getInitials(profile.full_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-foreground">{displayName}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4" />
                          Joined {formatDate(profile.created_at)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <PencilLine className="h-4 w-4" />
                          Updated {formatDate(profile.updated_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 min-w-0 md:mt-0">
                    <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                      <Mail className="h-4 w-4 shrink-0" />
                      <span className="truncate">{profile.email}</span>
                    </div>
                  </div>

                  {enableRoleActions && (
                    <div className="mt-4 flex flex-wrap gap-2 md:mt-0 md:justify-self-start">
                      <Badge
                        variant="outline"
                        className={cn('capitalize', getRoleClasses(profile.role))}
                      >
                        {profile.role}
                      </Badge>
                      {enablePlanActions && (
                        <Badge
                          variant="outline"
                          className={
                            profile.plan === 'pro'
                              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'border-border bg-muted text-muted-foreground'
                          }
                        >
                          {profile.plan === 'pro'
                            ? profile.paysWithStripe
                              ? 'Pro (Stripe)'
                              : 'Pro'
                            : 'Free'}
                        </Badge>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row md:mt-0 md:justify-end">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setEditTarget(profile);
                        setEditName(profile.full_name ?? '');
                      }}
                      className="w-full sm:w-auto"
                    >
                      Edit
                    </Button>
                    {enableRoleActions && profile.role !== 'owner' && (
                      <Button
                        onClick={() => setRoleTarget(profile)}
                        disabled={actionLoading === profile.id}
                        className="w-full sm:w-auto"
                      >
                        {profile.role === 'admin' ? 'Revoke Admin' : 'Grant Admin'}
                      </Button>
                    )}
                    {enablePlanActions && !profile.paysWithStripe && (
                      <Button
                        variant="outline"
                        onClick={() => setPlanTarget(profile)}
                        disabled={actionLoading === profile.id}
                        className="w-full sm:w-auto"
                      >
                        {profile.plan === 'pro' ? 'Remove Pro' : 'Grant Pro'}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center text-sm text-muted-foreground">
              No users to display.
            </div>
          )}
        </div>
      </div>

      {/* Edit name modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">Edit User</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Update profile for <strong>{editTarget.full_name?.trim() || 'Unnamed user'}</strong>
            </p>
            <label className="mt-4 block text-sm font-medium text-foreground">
              Full Name
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground"
                placeholder="Enter full name…"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setEditTarget(null);
                  setEditName('');
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleEditSave}
                disabled={!editName.trim() || actionLoading === editTarget.id}
              >
                {actionLoading === editTarget.id ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Plan change confirmation modal (owner only) */}
      {enablePlanActions && planTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">
              {planTarget.plan === 'pro' ? 'Remove Pro' : 'Grant Pro'}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {planTarget.plan === 'pro'
                ? `${planTarget.full_name?.trim() || 'This user'} will move back to the Free plan and its limits.`
                : `${planTarget.full_name?.trim() || 'This user'} will get every Pro feature for free, without Stripe, until you remove it.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPlanTarget(null)}>
                Cancel
              </Button>
              <Button
                onClick={() =>
                  handlePlanChange(planTarget.id, planTarget.plan === 'pro' ? 'revoke' : 'grant')
                }
                disabled={actionLoading === planTarget.id}
                variant={planTarget.plan === 'pro' ? 'destructive' : 'default'}
              >
                {actionLoading === planTarget.id
                  ? 'Processing…'
                  : planTarget.plan === 'pro'
                    ? 'Remove Pro'
                    : 'Grant Pro'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Role change confirmation modal (owner only) */}
      {enableRoleActions && roleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">
              {roleTarget.role === 'admin' ? 'Revoke Admin Role' : 'Grant Admin Role'}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {roleTarget.role === 'admin'
                ? `This will demote ${roleTarget.full_name?.trim() || 'this user'} from admin to regular user.`
                : `This will promote ${roleTarget.full_name?.trim() || 'this user'} to admin, granting elevated permissions.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRoleTarget(null)}>
                Cancel
              </Button>
              <Button
                onClick={() =>
                  handleRoleChange(roleTarget.id, roleTarget.role === 'admin' ? 'revoke' : 'grant')
                }
                disabled={actionLoading === roleTarget.id}
                variant={roleTarget.role === 'admin' ? 'destructive' : 'default'}
              >
                {actionLoading === roleTarget.id
                  ? 'Processing…'
                  : roleTarget.role === 'admin'
                    ? 'Revoke Admin'
                    : 'Grant Admin'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

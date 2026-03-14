import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';
import InviteAdminForm from '@/components/admin/InviteAdminForm';

export const metadata: Metadata = {
  title: 'Owner Dashboard',
  description: 'Owner-only dashboard for role governance, analytics, and system management.',
};

/** Formats an ISO timestamp into a readable locale date+time string. */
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

/** Returns a compact relative time string (e.g. "3m ago", "2d ago") from an ISO timestamp. */
function formatRelativeTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const diffMs = Date.now() - parsed.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 1) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  return `${Math.floor(diffMonths / 12)}y ago`;
}

export default async function OwnerDashboardPage() {
  // Use the session-aware client only for auth checks.
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/owner/dashboard');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (userRole !== 'owner') {
    redirect('/dashboard');
  }

  // Use the service role client for all data queries so RLS is bypassed.
  // This is safe because access has already been verified above — only a
  // confirmed owner reaches this point in the server component.
  const db = createServiceRoleClient();

  // Fire all dashboard queries in parallel to avoid waterfall round-trips.
  // Head-only counts use { count: 'exact', head: true } so no rows are transferred.
  const now = new Date();
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysAgoIso = thirtyDaysAgo.toISOString();

  const [
    { count: totalUsersCount },
    { count: totalReceiptsCount },
    { count: recentSignupsCount },
    { count: contactMessagesCount },
    { count: adminCount },
    { count: ownerCount },
    { data: allUsers },
    { data: recentReceipts },
    { data: recentAuditLogs },
    { data: recentContactMessages },
  ] = await Promise.all([
    db.from('profiles').select('*', { count: 'exact', head: true }),
    db.from('receipts').select('*', { count: 'exact', head: true }).is('deleted_at', null),
    db
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', thirtyDaysAgoIso),
    db.from('contact_messages').select('*', { count: 'exact', head: true }),
    db.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'admin'),
    db.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'owner'),
    db
      .from('profiles')
      .select('id, full_name, role, created_at, updated_at')
      .order('created_at', { ascending: false }),
    db
      .from('receipts')
      .select('id, user_id, merchant_name, amount, currency, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(10),
    db
      .from('audit_logs')
      .select(
        'id, actor_user_id, actor_role, actor_name, action, target_type, target_id, target_name, reason, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(15),
    db
      .from('contact_messages')
      .select('id, name, email, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const users = allUsers ?? [];
  const receipts = recentReceipts ?? [];
  const auditLogs = recentAuditLogs ?? [];
  const contactMessages = recentContactMessages ?? [];

  // Build per-user receipt count map.
  // Fetched separately after the main parallel block because it depends on
  // the user list returned above. Uses a single IN query rather than N+1 fetches.
  const userIds = users.map((u) => u.id);
  const { data: userReceiptRows } = userIds.length
    ? await db.from('receipts').select('user_id').in('user_id', userIds).is('deleted_at', null)
    : { data: [] };

  const receiptCountByUser = (userReceiptRows ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.user_id] = (acc[row.user_id] ?? 0) + 1;
    return acc;
  }, {});

  // Build the unified activity feed by merging recent signups and receipt uploads,
  // then sorting by timestamp descending and capping at 10 items for display.
  const receiptOwnerIds = [...new Set(receipts.map((r) => r.user_id))];
  const { data: receiptOwners } = receiptOwnerIds.length
    ? await db.from('profiles').select('id, full_name').in('id', receiptOwnerIds)
    : { data: [] };
  const ownerNameById = new Map(
    (receiptOwners ?? []).map((p) => [p.id, p.full_name?.trim() || 'Unnamed user'])
  );

  const activityFeed = [
    ...users.slice(0, 8).map((p) => ({
      id: `signup-${p.id}`,
      type: 'signup' as const,
      timestamp: p.created_at,
      description: `${p.full_name?.trim() || 'Unnamed user'} signed up`,
    })),
    ...receipts.map((r) => ({
      id: `receipt-${r.id}`,
      type: 'receipt' as const,
      timestamp: r.created_at,
      description: `${ownerNameById.get(r.user_id) ?? 'A user'} uploaded a receipt from ${r.merchant_name}`,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  // Shape profiles data into the format expected by UserManagementList.
  const managedUsers: ManagedUser[] = users.map((u) => ({
    id: u.id,
    full_name: u.full_name,
    role: u.role,
    created_at: u.created_at,
    updated_at: u.updated_at,
  }));
  // Admins and owners both appear in the "All Admin Accounts" table.
  const adminUsers = users.filter((u) => u.role === 'admin' || u.role === 'owner');

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Owner Dashboard</h1>
          <p className="mt-2 text-muted-foreground">
            Full system oversight — analytics, moderation, role governance, and admin invitations.
          </p>
        </div>

        {/* Navigation */}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/admin/dashboard"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Admin Dashboard
          </Link>
          <Link
            href="/admin/receipts"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Receipt Moderation
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/80"
          >
            User Dashboard
          </Link>
        </div>

        {/* Stat Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Total Users</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{totalUsersCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Admins</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{adminCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Owners</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{ownerCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Total Receipts</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{totalReceiptsCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Recent Signups</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{recentSignupsCount ?? 0}</p>
            <p className="mt-1 text-xs text-muted-foreground">Last 30 days</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-6">
            <p className="text-sm font-medium text-muted-foreground">Contact Messages</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{contactMessagesCount ?? 0}</p>
          </div>
        </div>

        {/* ============================================================ */}
        {/* OWNER-ONLY: Invite New Admin */}
        {/* ============================================================ */}
        <div className="mt-8 rounded-xl border-2 border-primary/30 bg-primary/5 p-6">
          <h2 className="text-xl font-semibold text-foreground">Invite New Admin</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter a name and email address. An invitation link will be sent — once confirmed, the
            account is created with admin privileges.
          </p>
          <div className="mt-4">
            <InviteAdminForm />
          </div>
        </div>

        {/* ============================================================ */}
        {/* OWNER-ONLY: Role Management */}
        {/* ============================================================ */}
        <div className="mt-8 rounded-xl border-2 border-primary/30 bg-primary/5 p-6">
          <h2 className="text-xl font-semibold text-foreground">Role Management</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Grant or revoke admin privileges for existing users. Edit any user profile.
          </p>
          <div className="mt-4">
            <UserManagementList initialUsers={managedUsers} actorRole="owner" />
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">Recent Activity</h2>
          {activityFeed.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {activityFeed.map((activity) => (
                <li
                  key={activity.id}
                  className="flex items-center gap-4 rounded-lg bg-muted/50 p-4"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm">
                    {activity.type === 'signup' ? '👤' : '🧾'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{activity.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatRelativeTime(activity.timestamp)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No activity recorded yet.</p>
          )}
        </div>

        {/* Audit Log */}
        {auditLogs.length > 0 && (
          <div className="mt-8 rounded-xl border border-border bg-background p-6">
            <h2 className="text-xl font-semibold text-foreground">Audit Log</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-3 font-medium text-muted-foreground">Action</th>
                    <th className="pb-3 font-medium text-muted-foreground">Performed By</th>
                    <th className="pb-3 font-medium text-muted-foreground">Target</th>
                    <th className="pb-3 font-medium text-muted-foreground">Reason</th>
                    <th className="pb-3 font-medium text-muted-foreground">When</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="border-b border-border last:border-0">
                      <td className="py-3 text-foreground">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            log.action.includes('grant') || log.action.includes('invite')
                              ? 'bg-green-500/10 text-green-600'
                              : log.action.includes('revoke') || log.action.includes('delete')
                                ? 'bg-destructive/10 text-destructive'
                                : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 text-foreground">
                        {log.actor_name || 'Unknown'}
                        <span className="ml-1 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                          {log.actor_role}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {log.target_name || `${log.target_type}/${log.target_id.slice(0, 8)}`}
                      </td>
                      <td className="py-3 text-muted-foreground">{log.reason || '—'}</td>
                      <td className="py-3 text-muted-foreground">
                        {formatRelativeTime(log.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Contact Messages */}
        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">Recent Contact Messages</h2>
          {contactMessages.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Email</th>
                    <th className="pb-3 font-medium text-muted-foreground">Message</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                    <th className="pb-3 font-medium text-muted-foreground">Received</th>
                  </tr>
                </thead>
                <tbody>
                  {contactMessages.map((msg) => (
                    <tr key={msg.id} className="border-b border-border last:border-0">
                      <td className="py-3 text-foreground">{msg.name}</td>
                      <td className="py-3 text-muted-foreground">{msg.email}</td>
                      <td
                        className="max-w-xs truncate py-3 text-muted-foreground"
                        title={msg.message}
                      >
                        {msg.message}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            msg.status === 'new'
                              ? 'bg-yellow-500/10 text-yellow-600'
                              : 'bg-green-500/10 text-green-600'
                          }`}
                        >
                          {msg.status}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {formatRelativeTime(msg.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No contact messages yet.</p>
          )}
        </div>

        {/* Admins Table */}
        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">All Admin Accounts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Includes all users with admin or owner privileges.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="pb-3 font-medium text-muted-foreground">Name</th>
                  <th className="pb-3 font-medium text-muted-foreground">Role</th>
                  <th className="pb-3 font-medium text-muted-foreground">Receipts</th>
                  <th className="pb-3 font-medium text-muted-foreground">Joined</th>
                </tr>
              </thead>
              <tbody>
                {adminUsers.length > 0 ? (
                  adminUsers.map((profile) => (
                    <tr key={profile.id} className="border-b border-border last:border-0">
                      <td className="py-3 text-foreground">
                        {profile.full_name?.trim() || 'Unnamed user'}
                      </td>
                      <td className="py-3">
                        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                          {profile.role}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {receiptCountByUser[profile.id] ?? 0}
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {formatDateTime(profile.created_at)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-4 text-muted-foreground" colSpan={4}>
                      No admin accounts to display.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Users Table */}
        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <h2 className="text-xl font-semibold text-foreground">All Users</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="pb-3 font-medium text-muted-foreground">Name</th>
                  <th className="pb-3 font-medium text-muted-foreground">Role</th>
                  <th className="pb-3 font-medium text-muted-foreground">Receipts</th>
                  <th className="pb-3 font-medium text-muted-foreground">Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.length > 0 ? (
                  users.map((profile) => (
                    <tr key={profile.id} className="border-b border-border last:border-0">
                      <td className="py-3 text-foreground">
                        {profile.full_name?.trim() || 'Unnamed user'}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            profile.role === 'admin' || profile.role === 'owner'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {profile.role}
                        </span>
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {receiptCountByUser[profile.id] ?? 0}
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {formatDateTime(profile.created_at)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-4 text-muted-foreground" colSpan={4}>
                      No users to display.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

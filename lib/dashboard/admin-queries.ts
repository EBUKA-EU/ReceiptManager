// Server-side data queries for the admin dashboard.
// Uses the session-aware Supabase client (with RLS).

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import { resolveAuditLogTargets } from '@/lib/dashboard/audit-log-targets';

export type AdminDashboardData = {
  totalUsersCount: number;
  totalReceiptsCount: number;
  recentSignupsCount: number;
  contactMessagesCount: number;
  users: Array<{ id: string; full_name: string | null; role: string | null; created_at: string }>;
  receiptCountByUser: Record<string, number>;
  activityFeed: Array<{
    id: string;
    type: 'signup' | 'receipt';
    timestamp: string;
    description: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_name: string | null;
    actor_role: string | null;
    action: string;
    target_type: string;
    target_id: string;
    target_name: string | null;
    reason: string | null;
    created_at: string;
  }>;
  contactMessages: Array<{
    id: string;
    name: string;
    email: string;
    message: string;
    status: string;
    created_at: string;
  }>;
};

export async function getAdminDashboardData(
  supabase: SupabaseClient<Database>
): Promise<AdminDashboardData> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysAgoIso = thirtyDaysAgo.toISOString();

  const [
    { count: totalUsersCount },
    { count: totalReceiptsCount },
    { count: recentSignupsCount },
    { count: contactMessagesCount },
    { data: recentUsers },
    { data: recentReceipts },
    { data: recentAuditLogs },
    { data: recentContactMessages },
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('receipts').select('*', { count: 'exact', head: true }).is('deleted_at', null),
    supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', thirtyDaysAgoIso),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }),
    supabase
      .from('profiles')
      .select('id, full_name, role, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('receipts')
      .select('id, user_id, merchant_name, amount, currency, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('audit_logs')
      .select(
        'id, actor_user_id, actor_role, actor_name, action, target_type, target_id, target_name, reason, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('contact_messages')
      .select('id, name, email, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const users = recentUsers ?? [];
  const receipts = recentReceipts ?? [];

  // Per-user receipt counts
  const userIds = users.map((u) => u.id);
  const { data: userReceiptRows } = userIds.length
    ? await supabase
        .from('receipts')
        .select('user_id')
        .in('user_id', userIds)
        .is('deleted_at', null)
    : { data: [] };

  const receiptCountByUser = (userReceiptRows ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.user_id] = (acc[row.user_id] ?? 0) + 1;
    return acc;
  }, {});

  // Activity feed: merge signups + recent receipt uploads
  const receiptOwnerIds = [...new Set(receipts.map((r) => r.user_id))];
  const { data: receiptOwners } = receiptOwnerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', receiptOwnerIds)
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

  const auditLogs = await resolveAuditLogTargets(
    supabase,
    (recentAuditLogs ?? []) as AdminDashboardData['auditLogs']
  );

  return {
    totalUsersCount: totalUsersCount ?? 0,
    totalReceiptsCount: totalReceiptsCount ?? 0,
    recentSignupsCount: recentSignupsCount ?? 0,
    contactMessagesCount: contactMessagesCount ?? 0,
    users,
    receiptCountByUser,
    activityFeed,
    auditLogs,
    contactMessages: (recentContactMessages ?? []) as AdminDashboardData['contactMessages'],
  };
}

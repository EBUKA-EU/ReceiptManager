// Server-side data queries for the owner dashboard.
// Uses the service role client to bypass RLS — only call after verifying owner role.

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveAuditLogTargets } from '@/lib/dashboard/audit-log-targets';

export type OwnerDashboardData = {
  totalUsersCount: number;
  totalReceiptsCount: number;
  recentSignupsCount: number;
  contactMessagesCount: number;
  proUsersCount: number;
  totalRevenue: number;
  adminCount: number;
  ownerCount: number;
  adminUsers: Array<{
    id: string;
    full_name: string | null;
    role: string | null;
    created_at: string;
  }>;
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

export async function getOwnerDashboardData(db: SupabaseClient): Promise<OwnerDashboardData> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysAgoIso = thirtyDaysAgo.toISOString();

  const [
    { count: totalUsersCount },
    { count: totalReceiptsCount },
    { count: recentSignupsCount },
    { count: contactMessagesCount },
    { data: activeSubscriptions },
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
    db
      .from('subscriptions')
      .select('plan_type, plan_amount, status, stripe_subscription_id')
      .in('status', ['active', 'trialing']),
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
  const subscriptions = activeSubscriptions ?? [];
  const proUsersCount = subscriptions.filter(
    (subscription: { plan_type: string }) => subscription.plan_type === 'pro'
  ).length;
  // Pro given by the owner has no Stripe subscription and earns nothing.
  const totalRevenue = subscriptions
    .filter(
      (subscription: { stripe_subscription_id: string | null }) =>
        subscription.stripe_subscription_id
    )
    .reduce(
      (sum: number, subscription: { plan_amount: number }) =>
        sum + Number(subscription.plan_amount ?? 0),
      0
    );

  const userIds = users.map((u: { id: string }) => u.id);
  const { data: userReceiptRows } = userIds.length
    ? await db.from('receipts').select('user_id').in('user_id', userIds).is('deleted_at', null)
    : { data: [] };

  const receiptCountByUser = (userReceiptRows ?? []).reduce<Record<string, number>>(
    (acc: Record<string, number>, row: { user_id: string }) => {
      acc[row.user_id] = (acc[row.user_id] ?? 0) + 1;
      return acc;
    },
    {}
  );

  // Activity feed
  const receiptOwnerIds = [...new Set(receipts.map((r: { user_id: string }) => r.user_id))];
  const { data: receiptOwners } = receiptOwnerIds.length
    ? await db.from('profiles').select('id, full_name').in('id', receiptOwnerIds)
    : { data: [] };
  const ownerNameById = new Map(
    (receiptOwners ?? []).map((p: { id: string; full_name: string | null }) => [
      p.id,
      p.full_name?.trim() || 'Unnamed user',
    ])
  );

  const activityFeed = [
    ...users.slice(0, 8).map((p: { id: string; full_name: string | null; created_at: string }) => ({
      id: `signup-${p.id}`,
      type: 'signup' as const,
      timestamp: p.created_at,
      description: `${p.full_name?.trim() || 'Unnamed user'} signed up`,
    })),
    ...receipts.map(
      (r: { id: string; user_id: string; merchant_name: string; created_at: string }) => ({
        id: `receipt-${r.id}`,
        type: 'receipt' as const,
        timestamp: r.created_at,
        description: `${ownerNameById.get(r.user_id) ?? 'A user'} uploaded a receipt from ${r.merchant_name}`,
      })
    ),
  ]
    .sort(
      (a: { timestamp: string }, b: { timestamp: string }) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, 10);

  const adminUsers = users.filter(
    (u: { role: string | null }) => u.role === 'admin' || u.role === 'owner'
  );

  const auditLogs = await resolveAuditLogTargets(
    db,
    (recentAuditLogs ?? []) as OwnerDashboardData['auditLogs']
  );

  return {
    totalUsersCount: totalUsersCount ?? 0,
    totalReceiptsCount: totalReceiptsCount ?? 0,
    recentSignupsCount: recentSignupsCount ?? 0,
    contactMessagesCount: contactMessagesCount ?? 0,
    proUsersCount,
    totalRevenue,
    adminCount: adminCount ?? 0,
    ownerCount: ownerCount ?? 0,
    adminUsers,
    receiptCountByUser,
    activityFeed,
    auditLogs,
    contactMessages: (recentContactMessages ?? []) as OwnerDashboardData['contactMessages'],
  };
}

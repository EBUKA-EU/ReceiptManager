// /admin/activity — recent platform activity feed.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';

export const metadata: Metadata = {
  title: 'Activity Feed — Admin',
  description: 'Recent platform activity including signups and receipt uploads.',
};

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
  return diffMonths < 12 ? `${diffMonths}mo ago` : `${Math.floor(diffMonths / 12)}y ago`;
}

export default async function AdminActivityPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/activity');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const [{ data: recentUsers }, { data: recentReceipts }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('receipts')
      .select('id, user_id, merchant_name, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const users = recentUsers ?? [];
  const receipts = recentReceipts ?? [];

  const receiptOwnerIds = [...new Set(receipts.map((r) => r.user_id))];
  const { data: receiptOwners } = receiptOwnerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', receiptOwnerIds)
    : { data: [] };
  const ownerNameById = new Map(
    (receiptOwners ?? []).map((p) => [p.id, p.full_name?.trim() || 'Unnamed user'])
  );

  const activityFeed = [
    ...users.map((p) => ({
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
    .slice(0, 30);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <PageHeader
          title="Activity Feed"
          description="Recent platform activity including new signups and receipt uploads."
        />
        <SectionCard title="Recent Activity">
          {activityFeed.length > 0 ? (
            <ul className="space-y-3">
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
            <EmptyState message="No activity recorded yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

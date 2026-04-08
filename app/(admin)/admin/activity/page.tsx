// /admin/activity — recent platform activity feed.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';
import ListFilters from '@/components/dashboard/ListFilters';
import PaginationControls from '@/components/dashboard/PaginationControls';
import {
  getPageParam,
  getPagination,
  getSearchParam,
  type SearchParamsInput,
} from '@/lib/dashboard/listing';

export const metadata: Metadata = {
  title: 'Activity Feed — Admin',
  description: 'Recent platform activity including signups and receipt uploads.',
  openGraph: {
    title: 'Activity Feed — Admin',
    description: 'Recent platform activity including signups and receipt uploads.',
  },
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

const PAGE_SIZE = 15;
const SOURCE_FETCH_LIMIT = 150;

type AdminActivityPageProps = {
  searchParams: Promise<SearchParamsInput>;
};

export default async function AdminActivityPage({ searchParams }: AdminActivityPageProps) {
  const resolvedSearchParams = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/activity');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const query = getSearchParam(resolvedSearchParams, 'q').trim().toLowerCase();
  const typeFilter = getSearchParam(resolvedSearchParams, 'type');
  const page = getPageParam(resolvedSearchParams);

  const [{ data: recentUsers }, { data: recentReceipts }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, created_at')
      .order('created_at', { ascending: false })
      .limit(SOURCE_FETCH_LIMIT),
    supabase
      .from('receipts')
      .select('id, user_id, merchant_name, created_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(SOURCE_FETCH_LIMIT),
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
    .filter((activity) => {
      const matchesType = !typeFilter || typeFilter === 'all' || activity.type === typeFilter;
      const matchesQuery = !query || activity.description.toLowerCase().includes(query);
      return matchesType && matchesQuery;
    });

  const pagination = getPagination(page, activityFeed.length, PAGE_SIZE);
  const visibleActivity = activityFeed.slice(
    pagination.offset,
    pagination.offset + pagination.pageSize
  );

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <PageHeader
          title="Activity Feed"
          description="Recent platform activity including new signups and receipt uploads."
        />

        <ListFilters
          key={`admin-activity-${query}-${typeFilter}`}
          pathname="/admin/activity"
          searchValue={query}
          searchPlaceholder="Search names or merchants"
          clearHref="/admin/activity"
          filters={[
            {
              name: 'type',
              label: 'Type',
              value: typeFilter || 'all',
              options: [
                { label: 'All activity', value: 'all' },
                { label: 'Signups', value: 'signup' },
                { label: 'Receipt uploads', value: 'receipt' },
              ],
            },
          ]}
        />

        <SectionCard title="Recent Activity">
          {visibleActivity.length > 0 ? (
            <ul className="space-y-3">
              {visibleActivity.map((activity) => (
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

        <PaginationControls
          pathname="/admin/activity"
          searchParams={resolvedSearchParams}
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalCount={pagination.totalCount}
          pageSize={pagination.pageSize}
        />
      </div>
    </div>
  );
}

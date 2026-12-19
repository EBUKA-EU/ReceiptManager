import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReceiptText, RefreshCw, Trash2 } from 'lucide-react';
import { buildIlikeSearchFilter, escapeLikePattern } from '@/lib/security/postgrest-filter';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptModerationList, {
  type ModerationReceipt,
} from '@/components/admin/ReceiptModerationList';
import SectionCard from '@/components/dashboard/SectionCard';
import ListFilters from '@/components/dashboard/ListFilters';
import PaginationControls from '@/components/dashboard/PaginationControls';
import {
  getPageParam,
  getPagination,
  getSearchParam,
  type SearchParamsInput,
} from '@/lib/dashboard/listing';

export const metadata: Metadata = {
  title: 'Receipt Moderation — Admin',
  description: 'Review and moderate all receipts across the platform.',
  openGraph: {
    title: 'Receipt Moderation — Admin',
    description: 'Review and moderate all receipts across the platform.',
  },
};

const PAGE_SIZE = 20;

type AdminReceiptsPageProps = {
  searchParams: Promise<SearchParamsInput>;
};

export default async function AdminReceiptsPage({ searchParams }: AdminReceiptsPageProps) {
  const resolvedSearchParams = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/receipts');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(userRole)) {
    redirect('/dashboard');
  }

  const query = getSearchParam(resolvedSearchParams, 'q').trim();
  const status = getSearchParam(resolvedSearchParams, 'status') || 'all';
  const category = getSearchParam(resolvedSearchParams, 'category');
  const page = getPageParam(resolvedSearchParams);

  const [{ data: categoryRows }, { count: activeReceiptsCount }, { count: deletedReceiptsCount }] =
    await Promise.all([
      supabase.from('receipts').select('category').not('category', 'is', null),
      supabase.from('receipts').select('id', { count: 'exact', head: true }).is('deleted_at', null),
      supabase
        .from('receipts')
        .select('id', { count: 'exact', head: true })
        .not('deleted_at', 'is', null),
    ]);

  const categoryOptions = Array.from(
    new Set((categoryRows ?? []).map((row) => row.category?.trim()).filter(Boolean))
  ) as string[];

  let ownerSearchIds: string[] = [];
  if (query) {
    const { data: ownerMatches } = await supabase
      .from('profiles')
      .select('id')
      .ilike('full_name', `%${escapeLikePattern(query)}%`)
      .limit(50);
    ownerSearchIds = (ownerMatches ?? []).map((row) => row.id);
  }

  let receiptsBaseQuery = supabase
    .from('receipts')
    .select(
      'id, user_id, merchant_name, amount, currency, category, purchased_at, created_at, deleted_at, deleted_by, delete_reason',
      { count: 'exact' }
    );

  if (status === 'active') {
    receiptsBaseQuery = receiptsBaseQuery.is('deleted_at', null);
  } else if (status === 'deleted') {
    receiptsBaseQuery = receiptsBaseQuery.not('deleted_at', 'is', null);
  }

  if (category) {
    receiptsBaseQuery = receiptsBaseQuery.eq('category', category);
  }

  if (query) {
    const textFilter = buildIlikeSearchFilter(['merchant_name', 'category'], query);
    // ownerSearchIds are UUIDs from the database, so they are safe to list.
    receiptsBaseQuery = receiptsBaseQuery.or(
      ownerSearchIds.length > 0
        ? `${textFilter},user_id.in.(${ownerSearchIds.join(',')})`
        : textFilter
    );
  }

  const { count: totalCount } = await receiptsBaseQuery;
  const pagination = getPagination(page, totalCount ?? 0, PAGE_SIZE);

  const { data: receipts } = await receiptsBaseQuery
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(pagination.offset, pagination.offset + PAGE_SIZE - 1);

  // Resolve owner names
  const currentOwnerIds = [...new Set((receipts ?? []).map((r) => r.user_id))];
  const { data: owners } = currentOwnerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', currentOwnerIds)
    : { data: [] };

  const ownerNameById = Object.fromEntries(
    (owners ?? []).map((p) => [p.id, p.full_name?.trim() || 'Unnamed user'])
  );

  const moderationReceipts: ModerationReceipt[] = (receipts ?? []).map((r) => ({
    ...r,
    owner_name: ownerNameById[r.user_id] ?? 'Unknown',
  }));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <ReceiptText className="h-3.5 w-3.5 text-primary" />
              Receipt Moderation
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Moderate every receipt with
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  faster triage and cleaner recovery paths.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Review submissions, verify owners, soft-delete invalid entries, and restore records
                when moderation decisions change.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ReceiptText className="h-4 w-4 text-primary" />
                <span>{pagination.totalCount} receipts in current result set</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <RefreshCw className="h-4 w-4 text-primary" />
                <span>{activeReceiptsCount ?? 0} active</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Trash2 className="h-4 w-4 text-primary" />
                <span>{deletedReceiptsCount ?? 0} soft deleted</span>
              </div>
            </div>
          </div>
        </section>

        <ListFilters
          key={`admin-receipts-${query}-${status}-${category}`}
          pathname="/admin/receipts"
          searchValue={query}
          searchPlaceholder="Search merchant, category, or owner"
          clearHref="/admin/receipts"
          filters={[
            {
              name: 'status',
              label: 'Status',
              value: status,
              options: [
                { label: 'All receipts', value: 'all' },
                { label: 'Active only', value: 'active' },
                { label: 'Deleted only', value: 'deleted' },
              ],
            },
            {
              name: 'category',
              label: 'Category',
              value: category,
              options: [
                { label: 'All categories', value: '' },
                ...categoryOptions.map((value) => ({ label: value, value })),
              ],
            },
          ]}
        />

        <SectionCard
          title="All Receipts"
          description="Switch between active and deleted entries, then take moderation actions without losing context."
        >
          <ReceiptModerationList initialReceipts={moderationReceipts} showLocalFilters={false} />
        </SectionCard>

        <PaginationControls
          pathname="/admin/receipts"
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

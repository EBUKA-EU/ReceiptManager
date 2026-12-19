// /admin/audit-logs — full audit trail for admin actions.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Clock3, ScrollText, ShieldCheck, Trash2 } from 'lucide-react';
import { buildIlikeSearchFilter } from '@/lib/security/postgrest-filter';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveAuditLogTargets } from '@/lib/dashboard/audit-log-targets';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';
import ListFilters from '@/components/dashboard/ListFilters';
import PaginationControls from '@/components/dashboard/PaginationControls';
import { Badge } from '@/components/ui/badge';
import {
  getPageParam,
  getPagination,
  getSearchParam,
  type SearchParamsInput,
} from '@/lib/dashboard/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Audit Logs — Admin',
  description: 'Full audit trail for all administrative actions on the platform.',
  openGraph: {
    title: 'Audit Logs — Admin',
    description: 'Full audit trail for all administrative actions on the platform.',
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

function getActionClasses(action: string) {
  if (action.includes('grant') || action.includes('invite')) {
    return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700';
  }

  if (action.includes('revoke') || action.includes('delete') || action.includes('remove')) {
    return 'border-destructive/20 bg-destructive/10 text-destructive';
  }

  return 'border-border bg-muted text-muted-foreground';
}

const PAGE_SIZE = 20;

type AdminAuditLogsPageProps = {
  searchParams: Promise<SearchParamsInput>;
};

export default async function AdminAuditLogsPage({ searchParams }: AdminAuditLogsPageProps) {
  const resolvedSearchParams = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/audit-logs');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const query = getSearchParam(resolvedSearchParams, 'q').trim();
  const actionFilter = getSearchParam(resolvedSearchParams, 'action');
  const targetType = getSearchParam(resolvedSearchParams, 'target');
  const page = getPageParam(resolvedSearchParams);

  let auditLogsQuery = supabase
    .from('audit_logs')
    .select(
      'id, actor_user_id, actor_role, actor_name, action, target_type, target_id, target_name, reason, created_at',
      { count: 'exact' }
    );

  if (query) {
    auditLogsQuery = auditLogsQuery.or(
      buildIlikeSearchFilter(['action', 'actor_name', 'target_name', 'reason'], query)
    );
  }

  if (actionFilter === 'privilege') {
    auditLogsQuery = auditLogsQuery.or(
      'action.ilike.%grant%,action.ilike.%revoke%,action.ilike.%invite%'
    );
  } else if (actionFilter === 'destructive') {
    auditLogsQuery = auditLogsQuery.or('action.ilike.%delete%,action.ilike.%remove%');
  }

  if (targetType) {
    auditLogsQuery = auditLogsQuery.eq('target_type', targetType);
  }

  const { count: totalCount } = await auditLogsQuery;
  const pagination = getPagination(page, totalCount ?? 0, PAGE_SIZE);

  const { data: auditLogs } = await auditLogsQuery
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + PAGE_SIZE - 1);

  const logs = await resolveAuditLogTargets(supabase, auditLogs ?? []);
  const privilegeChangesCount = logs.filter(
    (log) =>
      log.action.includes('grant') || log.action.includes('revoke') || log.action.includes('invite')
  ).length;
  const destructiveActionsCount = logs.filter(
    (log) => log.action.includes('delete') || log.action.includes('remove')
  ).length;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <ScrollText className="h-3.5 w-3.5 text-primary" />
              Audit Logs
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Keep the full administrative trail,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  readable on any screen.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Review the latest 100 administrative actions, trace who changed what, and spot
                high-risk activity without dealing with cramped tables on mobile.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ScrollText className="h-4 w-4 text-primary" />
                <span>{logs.length} entries loaded</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>{privilegeChangesCount} privilege changes</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Trash2 className="h-4 w-4 text-primary" />
                <span>{destructiveActionsCount} destructive actions</span>
              </div>
            </div>
          </div>
        </section>

        <ListFilters
          key={`admin-audit-${query}-${actionFilter}-${targetType}`}
          pathname="/admin/audit-logs"
          searchValue={query}
          searchPlaceholder="Search action, actor, target, or reason"
          clearHref="/admin/audit-logs"
          filters={[
            {
              name: 'action',
              label: 'Action class',
              value: actionFilter || 'all',
              options: [
                { label: 'All actions', value: 'all' },
                { label: 'Privilege changes', value: 'privilege' },
                { label: 'Destructive actions', value: 'destructive' },
              ],
            },
            {
              name: 'target',
              label: 'Target type',
              value: targetType,
              options: [
                { label: 'All targets', value: '' },
                { label: 'Receipt', value: 'receipt' },
                { label: 'User', value: 'user' },
                { label: 'Profile', value: 'profile' },
              ],
            },
          ]}
        />

        <SectionCard
          title={`${pagination.totalCount} entries`}
          description="Grouped for quick scanning on mobile and structured for deeper review on larger screens."
        >
          {logs.length > 0 ? (
            <div className="space-y-3">
              <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground md:grid">
                <span>Action</span>
                <span>Performed By</span>
                <span>Target</span>
                <span>Reason</span>
                <span>When</span>
              </div>

              {logs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 shadow-sm md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-center md:gap-4 md:px-5 md:py-4"
                >
                  <div>
                    <Badge
                      variant="outline"
                      className={cn('border capitalize', getActionClasses(log.action))}
                    >
                      {log.action}
                    </Badge>
                  </div>

                  <div className="mt-4 min-w-0 md:mt-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {log.actor_name || 'Unknown'}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      {log.actor_role}
                    </p>
                  </div>

                  <div className="mt-4 min-w-0 md:mt-0">
                    <p className="truncate text-sm text-foreground">
                      {log.target_name || `${log.target_type}/${log.target_id.slice(0, 8)}`}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      {log.target_type}
                    </p>
                  </div>

                  <div className="mt-4 text-sm text-muted-foreground md:mt-0">
                    {log.reason || 'No reason provided'}
                  </div>

                  <div className="mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground md:mt-0 md:justify-self-end">
                    <Clock3 className="h-4 w-4" />
                    <span>{formatRelativeTime(log.created_at)}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState message="No audit log entries yet." />
          )}
        </SectionCard>

        <PaginationControls
          pathname="/admin/audit-logs"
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

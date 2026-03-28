// /admin/audit-logs — full audit trail for admin actions.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveAuditLogTargets } from '@/lib/dashboard/audit-log-targets';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';

export const metadata: Metadata = {
  title: 'Audit Logs — Admin',
  description: 'Full audit trail for all administrative actions on the platform.',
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

export default async function AdminAuditLogsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/audit-logs');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const { data: auditLogs } = await supabase
    .from('audit_logs')
    .select(
      'id, actor_user_id, actor_role, actor_name, action, target_type, target_id, target_name, reason, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  const logs = await resolveAuditLogTargets(supabase, auditLogs ?? []);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Audit Logs"
          description="Full audit trail for all administrative actions on the platform."
        />
        <SectionCard title={`${logs.length} entries`}>
          {logs.length > 0 ? (
            <div className="overflow-x-auto">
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
                  {logs.map((log) => (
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
          ) : (
            <EmptyState message="No audit log entries yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

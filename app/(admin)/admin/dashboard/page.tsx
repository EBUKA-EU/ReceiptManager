// Admin dashboard — real analytics from Supabase.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MessageSquareMore, ShieldCheck, Sparkles } from 'lucide-react';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getAdminDashboardData } from '@/lib/dashboard/admin-queries';
import AnalyticsCard from '@/components/dashboard/AnalyticsCard';
import SectionCard from '@/components/dashboard/SectionCard';
import EmptyState from '@/components/dashboard/EmptyState';

export const metadata: Metadata = {
  title: 'Admin Dashboard',
  description: 'Admin-only dashboard for managing the application.',
  openGraph: {
    title: 'Admin Dashboard',
    description: 'Admin-only dashboard for managing the application.',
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
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  return `${Math.floor(diffMonths / 12)}y ago`;
}

export default async function AdminDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/dashboard');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(userRole)) {
    redirect('/dashboard');
  }

  const {
    totalUsersCount,
    totalReceiptsCount,
    recentSignupsCount,
    contactMessagesCount,
    activityFeed,
    auditLogs,
    contactMessages,
  } = await getAdminDashboardData(supabase);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Admin Overview
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Platform oversight,
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  without the noise.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Monitor account growth, receipt activity, audit history, and incoming support volume
                from one control surface.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <MessageSquareMore className="h-4 w-4 text-primary" />
                <span>{contactMessagesCount} inbox messages</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{recentSignupsCount} new users in the last 30 days</span>
              </div>
            </div>
          </div>
        </section>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <AnalyticsCard
            label="Total Users"
            value={totalUsersCount}
            note="All registered profiles"
          />
          <AnalyticsCard
            label="Total Receipts"
            value={totalReceiptsCount}
            note="Active receipts on platform"
          />
          <AnalyticsCard
            label="Recent Signups"
            value={recentSignupsCount}
            note="Last 30 days"
            className="hidden sm:block"
          />
          <AnalyticsCard
            label="Contact Messages"
            value={contactMessagesCount}
            note="Total messages received"
            className="hidden sm:block"
          />
        </div>

        {/* Recent Activity Feed */}
        <SectionCard title="Recent Activity">
          {activityFeed.length > 0 ? (
            <>
              <ul className="space-y-3">
                {activityFeed.slice(0, 10).map((activity) => (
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
              {activityFeed.length > 5 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Visit the{' '}
                  <Link href="/admin/activity" className="font-medium text-primary hover:underline">
                    Activity Feed
                  </Link>{' '}
                  to see all activity.
                </p>
              )}
            </>
          ) : (
            <EmptyState message="No activity recorded yet." />
          )}
        </SectionCard>

        {/* Audit Log */}
        {auditLogs.length > 0 && (
          <SectionCard title="Recent Audit Log">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-3 font-medium text-muted-foreground">Action</th>
                    <th className="pb-3 font-medium text-muted-foreground">Admin</th>
                    <th className="pb-3 font-medium text-muted-foreground">Target</th>
                    <th className="pb-3 font-medium text-muted-foreground">Reason</th>
                    <th className="pb-3 font-medium text-muted-foreground">When</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.slice(0, 10).map((log) => (
                    <tr key={log.id} className="border-b border-border last:border-0">
                      <td className="py-3 text-foreground">{log.action}</td>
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
            {auditLogs.length > 5 && (
              <p className="mt-4 text-sm text-muted-foreground">
                Visit{' '}
                <Link href="/admin/audit-logs" className="font-medium text-primary hover:underline">
                  Audit Logs
                </Link>{' '}
                to see the full log.
              </p>
            )}
          </SectionCard>
        )}

        {/* Contact Messages */}
        <SectionCard title="Recent Contact Messages">
          {contactMessages.length > 0 ? (
            <>
              <div className="overflow-x-auto">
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
                    {contactMessages.slice(0, 10).map((msg) => (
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
              {contactMessages.length > 5 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Visit{' '}
                  <Link
                    href="/admin/contact-messages"
                    className="font-medium text-primary hover:underline"
                  >
                    Contact Messages
                  </Link>{' '}
                  to see all messages.
                </p>
              )}
            </>
          ) : (
            <EmptyState message="No contact messages yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

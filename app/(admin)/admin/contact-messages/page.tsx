// /admin/contact-messages — support message inbox.
// Server component fetches initial data and passes it to the client component,
// which then polls the API for real-time updates.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Mail } from 'lucide-react';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import ContactMessagesList from '@/components/admin/ContactMessagesList';

export const metadata: Metadata = {
  title: 'Contact Messages — Admin',
  description: 'View support messages submitted via the contact form.',
};

const PAGE_SIZE = 20;

function truncateMessage(text: string, max = 100) {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export default async function AdminContactMessagesPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/contact-messages');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const [{ data: messages, count }, { count: unreadCount }] = await Promise.all([
    supabase
      .from('contact_messages')
      .select('id, name, email, message, status, read_at, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false })
      .range(0, PAGE_SIZE - 1),
    supabase
      .from('contact_messages')
      .select('*', { count: 'exact', head: true })
      .is('read_at', null),
  ]);

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Contact Messages"
          description="View support messages submitted via the contact form."
        />
        <SectionCard title="Inbox">
          {msgs.length > 0 ? (
            <>
              <div className="space-y-4 md:hidden">
                {msgs.map((msg) => (
                  <article
                    key={msg.id}
                    className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-5 text-center shadow-sm"
                  >
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                        <Mail className="h-5 w-5" />
                      </div>

                      <div>
                        <p className="text-lg font-semibold text-foreground">{msg.name}</p>
                        <p className="mt-1 truncate text-sm text-muted-foreground">{msg.email}</p>
                      </div>

                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                          msg.status === 'new'
                            ? 'bg-yellow-500/10 text-yellow-600'
                            : 'bg-green-500/10 text-green-600'
                        }`}
                      >
                        {msg.status}
                      </span>

                      <p
                        className="max-w-full truncate text-sm text-muted-foreground"
                        title={msg.message}
                      >
                        {msg.message}
                      </p>

                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                        {formatRelativeTime(msg.created_at)}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              <div className="hidden overflow-x-auto md:block">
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
                    {msgs.map((msg) => (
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
            </>
          ) : (
            <EmptyState message="No contact messages yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

// /admin/contact-messages — support message inbox.
// Server component fetches initial data and passes it to the client component,
// which then polls the API for real-time updates.

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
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
          <ContactMessagesList
            initialMessages={messages ?? []}
            initialPagination={{
              page: 1,
              pageSize: PAGE_SIZE,
              totalCount,
              totalPages,
              unreadCount: unreadCount ?? 0,
            }}
          />
        </SectionCard>
      </div>
    </div>
  );
}

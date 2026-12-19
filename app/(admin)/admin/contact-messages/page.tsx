// /admin/contact-messages — support message inbox.
// Server component fetches initial data and passes it to the client component,
// which then polls the API for real-time updates.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { buildIlikeSearchFilter } from '@/lib/security/postgrest-filter';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import ContactMessagesList from '@/components/admin/ContactMessagesList';
import ListFilters from '@/components/dashboard/ListFilters';
import {
  getPageParam,
  getPagination,
  getSearchParam,
  type SearchParamsInput,
} from '@/lib/dashboard/listing';

export const metadata: Metadata = {
  title: 'Contact Messages — Admin',
  description: 'View support messages submitted via the contact form.',
  openGraph: {
    title: 'Contact Messages — Admin',
    description: 'View support messages submitted via the contact form.',
  },
};

const PAGE_SIZE = 20;

type AdminContactMessagesPageProps = {
  searchParams: Promise<SearchParamsInput>;
};

export default async function AdminContactMessagesPage({
  searchParams,
}: AdminContactMessagesPageProps) {
  const resolvedSearchParams = await searchParams;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/contact-messages');

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const serviceClient = createServiceRoleClient();
  const query = getSearchParam(resolvedSearchParams, 'q').trim();
  const status = getSearchParam(resolvedSearchParams, 'status') || 'all';
  const page = getPageParam(resolvedSearchParams);

  let messagesQuery = serviceClient
    .from('contact_messages')
    .select('id, name, email, message, status, read_at, created_at', {
      count: 'exact',
    });

  if (query) {
    messagesQuery = messagesQuery.or(buildIlikeSearchFilter(['name', 'email', 'message'], query));
  }

  if (status === 'new' || status === 'resolved') {
    messagesQuery = messagesQuery.eq('status', status);
  } else if (status === 'unread') {
    messagesQuery = messagesQuery.is('read_at', null);
  } else if (status === 'read') {
    messagesQuery = messagesQuery.not('read_at', 'is', null);
  }

  const [{ count: totalCount }, { count: unreadCount }] = await Promise.all([
    messagesQuery,
    serviceClient
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null),
  ]);
  const pagination = getPagination(page, totalCount ?? 0, PAGE_SIZE);
  const { data: messages } = await messagesQuery
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + PAGE_SIZE - 1);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Contact Messages"
          description={`${pagination.totalCount} total message${pagination.totalCount !== 1 ? 's' : ''} · ${unreadCount ?? 0} unread`}
        />
        <ListFilters
          key={`admin-contact-${query}-${status}`}
          pathname="/admin/contact-messages"
          searchValue={query}
          searchPlaceholder="Search sender, email, or message text"
          clearHref="/admin/contact-messages"
          filters={[
            {
              name: 'status',
              label: 'Status',
              value: status,
              options: [
                { label: 'All messages', value: 'all' },
                { label: 'Unread', value: 'unread' },
                { label: 'Read', value: 'read' },
                { label: 'New', value: 'new' },
                { label: 'Resolved', value: 'resolved' },
              ],
            },
          ]}
        />
        <SectionCard title="Inbox">
          <ContactMessagesList
            messages={messages ?? []}
            pagination={{
              page: pagination.page,
              pageSize: PAGE_SIZE,
              totalCount: pagination.totalCount,
              totalPages: pagination.totalPages,
              unreadCount: unreadCount ?? 0,
            }}
            pathname="/admin/contact-messages"
            searchParams={resolvedSearchParams}
          />
        </SectionCard>
      </div>
    </div>
  );
}

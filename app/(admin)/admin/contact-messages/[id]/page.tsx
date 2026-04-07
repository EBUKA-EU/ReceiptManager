// /admin/contact-messages/[id] — full detail view for a single contact message.
// Auto-marks the message as read when an admin opens it for the first time.

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';
import ContactMessageActions from '@/components/admin/ContactMessageActions';

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { title: 'Contact Message — Admin', description: 'Sign in to view this message.' };
  }

  const { data: msg } = await supabase
    .from('contact_messages')
    .select('name, email, created_at')
    .eq('id', id)
    .maybeSingle();

  if (!msg) {
    return {
      title: 'Message Not Found — Admin',
      description: 'This contact message does not exist.',
    };
  }

  const date = new Date(msg.created_at);
  const formattedDate = Number.isNaN(date.getTime())
    ? msg.created_at
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const title = `Message from ${msg.name} — Admin`;
  const description = `Contact message from ${msg.name} (${msg.email}) submitted ${formattedDate}.`;

  return {
    title,
    description,
    openGraph: { title, description },
  };
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function ContactMessageDetailPage({ params }: PageProps) {
  const { id } = await params;

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect(`/login?next=/admin/contact-messages/${id}`);

  const userRole = await resolveUserRole(supabase, user);
  if (!isAdminOrOwner(userRole)) redirect('/dashboard');

  const { data: msg } = await supabase
    .from('contact_messages')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!msg) notFound();

  // Auto-mark as read the first time an admin opens the message.
  // Uses the service role client to bypass RLS. Only updates if read_at is null
  // to avoid resetting the timestamp on subsequent views.
  if (!msg.read_at) {
    const serviceClient = createServiceRoleClient();
    await serviceClient
      .from('contact_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .is('read_at', null);
  }

  const senderLabel = msg.user_id ? 'Authenticated User' : 'Guest';

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Contact Message">
          <Link
            href="/admin/contact-messages"
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
          >
            ← Back to Inbox
          </Link>
        </PageHeader>

        <SectionCard title="Sender Details">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Name
              </dt>
              <dd className="mt-1 text-foreground">{msg.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Email
              </dt>
              <dd className="mt-1 text-foreground">{msg.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Sender Type
              </dt>
              <dd className="mt-1">
                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${
                    msg.user_id ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {senderLabel}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Received
              </dt>
              <dd className="mt-1 text-foreground">{formatDate(msg.created_at)}</dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard title="Message">
          <p className="whitespace-pre-wrap leading-relaxed text-foreground">{msg.message}</p>
        </SectionCard>

        <SectionCard title="Status">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="mb-2 text-sm text-muted-foreground">Current status:</p>
              <span
                className={`rounded-full px-3 py-1 text-sm font-medium ${
                  msg.status === 'new'
                    ? 'bg-yellow-500/10 text-yellow-600'
                    : 'bg-green-500/10 text-green-600'
                }`}
              >
                {msg.status === 'new' ? 'New' : 'Resolved'}
              </span>
            </div>
            <ContactMessageActions messageId={msg.id} currentStatus={msg.status} />
          </div>
        </SectionCard>

        {(msg.source_ip || msg.user_agent) && (
          <SectionCard title="Technical Details">
            <dl className="space-y-3">
              {msg.source_ip && (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Source IP
                  </dt>
                  <dd className="mt-1 font-mono text-sm text-foreground">{msg.source_ip}</dd>
                </div>
              )}
              {msg.user_agent && (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    User Agent
                  </dt>
                  <dd className="mt-1 break-all font-mono text-sm text-muted-foreground">
                    {msg.user_agent}
                  </dd>
                </div>
              )}
            </dl>
          </SectionCard>
        )}
      </div>
    </div>
  );
}

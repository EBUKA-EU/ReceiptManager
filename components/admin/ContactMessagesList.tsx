import Link from 'next/link';
import { Clock3, Mail, MessageSquareText } from 'lucide-react';
import EmptyState from '@/components/dashboard/EmptyState';
import PaginationControls from '@/components/dashboard/PaginationControls';
import type { SearchParamsInput } from '@/lib/dashboard/listing';

type ContactMessage = {
  id: string;
  name: string;
  email: string;
  message: string;
  status: 'new' | 'resolved';
  read_at: string | null;
  created_at: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  unreadCount: number;
};

type Props = {
  messages: ContactMessage[];
  pagination: Pagination;
  pathname: string;
  searchParams: SearchParamsInput;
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

function truncateMessage(text: string, max = 100) {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

function getStatusClasses(status: ContactMessage['status']) {
  return status === 'new' ? 'bg-yellow-500/10 text-yellow-600' : 'bg-green-500/10 text-green-600';
}

export default function ContactMessagesList({
  messages,
  pagination,
  pathname,
  searchParams,
}: Props) {
  const totalCount = pagination.totalCount;
  const unread = pagination.unreadCount;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-muted/20 px-4 py-3 text-center sm:text-left">
        <p className="text-sm text-muted-foreground">
          {totalCount} total message{totalCount !== 1 ? 's' : ''} &middot; {unread} unread
        </p>
      </div>

      {messages.length > 0 ? (
        <>
          <div className="space-y-4 md:hidden">
            {messages.map((msg) => (
              <article
                key={msg.id}
                className={`rounded-3xl border p-5 text-center shadow-sm ${
                  !msg.read_at
                    ? 'border-primary/20 bg-gradient-to-br from-primary/10 via-background to-background'
                    : 'border-border bg-gradient-to-br from-background via-background to-primary/5'
                }`}
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                    <Mail className="h-5 w-5" />
                  </div>

                  <div className="space-y-1">
                    <p
                      className={`text-lg text-foreground ${!msg.read_at ? 'font-bold' : 'font-semibold'}`}
                    >
                      {msg.name}
                    </p>
                    <p
                      className={`break-all text-sm ${!msg.read_at ? 'font-medium text-foreground' : 'text-muted-foreground'}`}
                    >
                      {msg.email}
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2 text-xs">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 font-medium ${getStatusClasses(msg.status)}`}
                    >
                      {msg.status}
                    </span>
                    {!msg.read_at && (
                      <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
                        Unread
                      </span>
                    )}
                  </div>

                  <div className="w-full rounded-2xl border border-border bg-background/80 p-4 text-left">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Message
                    </div>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground" title={msg.message}>
                      {truncateMessage(msg.message, 180)}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    <Clock3 className="h-3.5 w-3.5" />
                    {formatRelativeTime(msg.created_at)}
                  </div>

                  <Link
                    href={`/admin/contact-messages/${msg.id}`}
                    className="inline-flex w-full items-center justify-center rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-primary transition-colors hover:bg-muted"
                  >
                    View message
                  </Link>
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
                  <th className="pb-3 font-medium text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {messages.map((msg) => (
                  <tr
                    key={msg.id}
                    className={`border-b border-border last:border-0 ${!msg.read_at ? 'bg-primary/5' : ''}`}
                  >
                    <td
                      className={`py-3 text-foreground ${!msg.read_at ? 'font-bold' : 'font-normal'}`}
                    >
                      {msg.name}
                    </td>
                    <td
                      className={`py-3 ${!msg.read_at ? 'font-bold text-foreground' : 'font-normal text-muted-foreground'}`}
                    >
                      {msg.email}
                    </td>
                    <td
                      className={`max-w-xs py-3 ${!msg.read_at ? 'font-bold text-foreground' : 'font-normal text-muted-foreground'}`}
                      title={msg.message}
                    >
                      {truncateMessage(msg.message)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusClasses(msg.status)}`}
                      >
                        {msg.status}
                      </span>
                    </td>
                    <td className="py-3 text-muted-foreground">
                      {formatRelativeTime(msg.created_at)}
                    </td>
                    <td className="py-3">
                      <Link
                        href={`/admin/contact-messages/${msg.id}`}
                        className="rounded-md px-3 py-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
                      >
                        View message
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <EmptyState message="No contact messages match the current filters." />
      )}

      <PaginationControls
        pathname={pathname}
        searchParams={searchParams}
        page={pagination.page}
        totalPages={pagination.totalPages}
        totalCount={pagination.totalCount}
        pageSize={pagination.pageSize}
      />
    </div>
  );
}

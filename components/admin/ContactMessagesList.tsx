'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Clock3, Mail, MessageSquareText } from 'lucide-react';
import EmptyState from '@/components/dashboard/EmptyState';

const POLL_INTERVAL_MS = 10_000;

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

type ApiResponse = {
  data: ContactMessage[];
  pagination: Pagination;
};

type Props = {
  initialMessages: ContactMessage[];
  initialPagination: Pagination;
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

export default function ContactMessagesList({ initialMessages, initialPagination }: Props) {
  const [messages, setMessages] = useState<ContactMessage[]>(initialMessages);
  const [pagination, setPagination] = useState<Pagination>(initialPagination);
  const [page, setPage] = useState(1);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fetchingRef = useRef(false);

  const fetchMessages = useCallback(async (targetPage: number) => {
    // Skip if a previous fetch is still in flight
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    // Abort any lingering request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPolling(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/contact-messages?page=${targetPage}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        let message = 'Failed to fetch contact messages.';
        try {
          const payload = (await res.json()) as { error?: string; message?: string };
          message = payload.message ?? payload.error ?? message;
        } catch {
          // Non-JSON body
        }
        throw new Error(message);
      }

      const json = (await res.json()) as ApiResponse;
      setMessages(json.data);
      setPagination(json.pagination);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setPolling(false);
      fetchingRef.current = false;
    }
  }, []);

  // Poll for real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      fetchMessages(page);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [page, fetchMessages]);

  // Fetch when page changes (skip page 1 on mount since we have initial data)
  useEffect(() => {
    if (page !== 1) {
      fetchMessages(page);
    }
  }, [page, fetchMessages]);

  const totalCount = pagination.totalCount;
  const totalPages = pagination.totalPages;
  const unread = pagination.unreadCount;

  function handlePageChange(newPage: number) {
    setPage(newPage);
  }

  function markAsRead(id: string) {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === id && !msg.read_at ? { ...msg, read_at: new Date().toISOString() } : msg
      )
    );
    setPagination((prev) => ({
      ...prev,
      unreadCount: Math.max(0, prev.unreadCount - 1),
    }));
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-muted/20 px-4 py-3 text-center sm:flex sm:items-center sm:justify-between sm:text-left">
        <p className="text-sm text-muted-foreground">
          {totalCount} total message{totalCount !== 1 ? 's' : ''} &middot; {unread} unread
        </p>
        {polling && (
          <div className="mt-2 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground sm:mt-0">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border border-muted-foreground border-t-transparent" />
            Syncing
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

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
                      className={`text-sm ${!msg.read_at ? 'font-medium text-foreground' : 'text-muted-foreground'} break-all`}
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
                    onClick={() => markAsRead(msg.id)}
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
                    className={`border-b border-border last:border-0 ${
                      !msg.read_at ? 'bg-primary/5' : ''
                    }`}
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
                        onClick={() => markAsRead(msg.id)}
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
        <EmptyState message="No contact messages yet." />
      )}

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 border-t border-border pt-4 text-center text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex flex-col gap-2 sm:flex-row">
            {page > 1 && (
              <button
                onClick={() => handlePageChange(page - 1)}
                className="rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                ← Previous
              </button>
            )}
            {page < totalPages && (
              <button
                onClick={() => handlePageChange(page + 1)}
                className="rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                Next →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

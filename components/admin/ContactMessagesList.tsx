'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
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
      <p className="text-sm text-muted-foreground">
        {totalCount} total message{totalCount !== 1 ? 's' : ''} &middot; {unread} unread
        {polling && (
          <span className="ml-2 inline-block h-3 w-3 animate-spin rounded-full border border-muted-foreground border-t-transparent" />
        )}
      </p>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {messages.length > 0 ? (
        <div className="overflow-x-auto">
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
      ) : (
        <EmptyState message="No contact messages yet." />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4 text-sm text-muted-foreground">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <button
                onClick={() => handlePageChange(page - 1)}
                className="rounded-md border border-border px-3 py-1 text-xs font-medium hover:bg-muted"
              >
                ← Previous
              </button>
            )}
            {page < totalPages && (
              <button
                onClick={() => handlePageChange(page + 1)}
                className="rounded-md border border-border px-3 py-1 text-xs font-medium hover:bg-muted"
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

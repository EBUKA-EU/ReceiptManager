'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import ReceiptList, { type ReceiptListItem } from '@/components/receipts/ReceiptList';

type Props = {
  initialReceipts: ReceiptListItem[];
  totalCount: number;
  pageSize: number;
  query: string;
  category: string;
};

type ReceiptListResponse = {
  data: ReceiptListItem[];
  pagination: {
    totalCount: number;
    page: number;
    pageSize: number;
    hasMore: boolean;
  };
};

export default function InfiniteReceiptList({
  initialReceipts,
  totalCount,
  pageSize,
  query,
  category,
}: Props) {
  const [receipts, setReceipts] = useState(initialReceipts);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(initialReceipts.length < totalCount);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const filterKey = useMemo(() => JSON.stringify({ query, category }), [query, category]);

  useEffect(() => {
    setReceipts(initialReceipts);
    setPage(1);
    setHasMore(initialReceipts.length < totalCount);
    setError(null);
    setLoading(false);
  }, [initialReceipts, totalCount, filterKey]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          void loadMore();
        }
      },
      {
        rootMargin: '240px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, page, filterKey]);

  async function loadMore() {
    if (loading || !hasMore) return;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        page: String(page + 1),
        pageSize: String(pageSize),
      });

      if (query) params.set('q', query);
      if (category) params.set('category', category);

      const response = await fetch(`/api/receipts?${params.toString()}`, {
        method: 'GET',
      });

      const payload = (await response.json()) as ReceiptListResponse & {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        throw new Error(payload.message ?? payload.error ?? 'Failed to load more receipts.');
      }

      setReceipts((current) => {
        const seen = new Set(current.map((receipt) => receipt.id));
        const incoming = payload.data.filter((receipt) => !seen.has(receipt.id));
        return [...current, ...incoming];
      });
      setPage(payload.pagination.page);
      setHasMore(payload.pagination.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more receipts.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <ReceiptList initialReceipts={receipts} />

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {receipts.length > 0 && (
        <div className="rounded-2xl border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          Showing {receipts.length} of {totalCount} receipts
        </div>
      )}

      {hasMore ? (
        <div ref={loadMoreRef} className="flex justify-center py-2">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            className="rounded-2xl border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Loading more...' : 'Load more'}
          </button>
        </div>
      ) : receipts.length > 0 ? (
        <div className="py-2 text-center text-sm text-muted-foreground">
          You have reached the end of your receipts.
        </div>
      ) : null}
    </div>
  );
}

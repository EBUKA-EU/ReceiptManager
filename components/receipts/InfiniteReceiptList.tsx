'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  // Receipts deleted since the list was loaded; keeps the shown total right.
  const [deletedCount, setDeletedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(initialReceipts.length < totalCount);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  // State updates are not visible until the next render, so a ref is used to
  // block a second load starting before the first one has re-rendered.
  const inFlightRef = useRef(false);
  // Bumped whenever the list is reset, so responses for an earlier filter are
  // discarded instead of being appended to the new list.
  const generationRef = useRef(0);

  const filterKey = useMemo(() => JSON.stringify({ query, category }), [query, category]);

  useEffect(() => {
    generationRef.current += 1;
    inFlightRef.current = false;
    setReceipts(initialReceipts);
    setDeletedCount(0);
    setHasMore(initialReceipts.length < totalCount);
    setError(null);
    setLoading(false);
  }, [initialReceipts, totalCount, filterKey]);

  const loadMore = useCallback(async () => {
    if (inFlightRef.current || !hasMore) return;

    inFlightRef.current = true;
    const generation = generationRef.current;
    setLoading(true);
    setError(null);

    try {
      // Continue from the number of receipts shown, not a page number: after a
      // delete every later receipt moves up one place, and a page-based
      // request would skip one.
      const params = new URLSearchParams({
        offset: String(receipts.length),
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

      if (generation !== generationRef.current) return;

      if (!response.ok) {
        throw new Error(payload.message ?? payload.error ?? 'Failed to load more receipts.');
      }

      setReceipts((current) => {
        const seen = new Set(current.map((receipt) => receipt.id));
        const incoming = payload.data.filter((receipt) => !seen.has(receipt.id));
        return [...current, ...incoming];
      });
      setHasMore(payload.pagination.hasMore);
    } catch (err) {
      if (generation !== generationRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load more receipts.');
    } finally {
      if (generation === generationRef.current) {
        inFlightRef.current = false;
        setLoading(false);
      }
    }
  }, [hasMore, receipts.length, pageSize, query, category]);

  // Drop a deleted receipt here too. Otherwise the next "Load more" hands the
  // old list back to ReceiptList and the deleted receipt reappears.
  const handleReceiptDeleted = useCallback((receiptId: string) => {
    setReceipts((current) => current.filter((receipt) => receipt.id !== receiptId));
    setDeletedCount((count) => count + 1);
  }, []);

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
  }, [hasMore, loading, loadMore]);

  return (
    <div className="space-y-4">
      <ReceiptList initialReceipts={receipts} onReceiptDeleted={handleReceiptDeleted} />

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {receipts.length > 0 && (
        <div className="rounded-2xl border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
          Showing {receipts.length} of {Math.max(totalCount - deletedCount, receipts.length)}{' '}
          receipts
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

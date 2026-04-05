import Link from 'next/link';
import { buildQueryString, type SearchParamsInput } from '@/lib/dashboard/listing';

type Props = {
  pathname: string;
  searchParams: SearchParamsInput;
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
};

export default function PaginationControls({
  pathname,
  searchParams,
  page,
  totalPages,
  totalCount,
  pageSize,
}: Props) {
  const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalCount);

  if (totalPages <= 1) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
        <span>
          Showing {start}-{end} of {totalCount}
        </span>
        <span>Page 1 of 1</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        Showing {start}-{end} of {totalCount}
      </span>

      <div className="flex items-center gap-2">
        <Link
          href={`${pathname}${buildQueryString(searchParams, { page: page - 1 })}`}
          aria-disabled={page <= 1}
          className={`rounded-xl border px-3 py-2 font-medium transition-colors ${
            page <= 1
              ? 'pointer-events-none border-border/60 text-muted-foreground/50'
              : 'border-border text-foreground hover:bg-muted'
          }`}
        >
          Previous
        </Link>
        <span>
          Page {page} of {totalPages}
        </span>
        <Link
          href={`${pathname}${buildQueryString(searchParams, { page: page + 1 })}`}
          aria-disabled={page >= totalPages}
          className={`rounded-xl border px-3 py-2 font-medium transition-colors ${
            page >= totalPages
              ? 'pointer-events-none border-border/60 text-muted-foreground/50'
              : 'border-border text-foreground hover:bg-muted'
          }`}
        >
          Next
        </Link>
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

type FilterOption = {
  label: string;
  value: string;
};

type FilterField = {
  name: string;
  label: string;
  value: string;
  options: FilterOption[];
};

type Props = {
  pathname: string;
  searchValue: string;
  searchPlaceholder: string;
  filters?: FilterField[];
  clearHref: string;
};

export default function ListFilters({
  pathname,
  searchValue,
  searchPlaceholder,
  filters = [],
  clearHref,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(searchValue);
  const [filterValues, setFilterValues] = useState<Record<string, string>>(
    Object.fromEntries(filters.map((filter) => [filter.name, filter.value]))
  );

  const hasActiveFilters = useMemo(
    () => Boolean(query.trim()) || Object.values(filterValues).some(Boolean),
    [query, filterValues]
  );

  function applyFilters() {
    const params = new URLSearchParams();
    const trimmedQuery = query.trim();

    if (trimmedQuery) {
      params.set('q', trimmedQuery);
    }

    Object.entries(filterValues).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      }
    });

    const nextUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
    startTransition(() => {
      router.push(nextUrl);
    });
  }

  function clearFilters() {
    setQuery('');
    setFilterValues(Object.fromEntries(filters.map((filter) => [filter.name, ''])));
    startTransition(() => {
      router.push(clearHref);
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        applyFilters();
      }}
      className="rounded-3xl border border-border bg-background/95 p-4 shadow-sm"
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,0.9fr))]">
        <div>
          <label
            htmlFor="list-search"
            className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"
          >
            Search
          </label>
          <input
            id="list-search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none ring-0 transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
        </div>

        {filters.map((filter) => (
          <div key={filter.name}>
            <label
              htmlFor={filter.name}
              className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"
            >
              {filter.label}
            </label>
            <select
              id={filter.name}
              name={filter.name}
              value={filterValues[filter.name] ?? ''}
              onChange={(event) =>
                setFilterValues((current) => ({
                  ...current,
                  [filter.name]: event.target.value,
                }))
              }
              className="w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors focus:border-primary"
            >
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          onClick={clearFilters}
          disabled={isPending || !hasActiveFilters}
          className="inline-flex items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          Clear
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? 'Applying…' : 'Apply'}
        </button>
      </div>
    </form>
  );
}

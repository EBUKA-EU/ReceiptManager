/**
 * Supabase (PostgREST) returns at most 1000 rows per request by default, so a
 * single query for "all receipts" silently stops at 1000. This reads a query
 * page by page until every row is loaded.
 *
 * `fetchPage` must apply a stable order (end with a unique column such as id),
 * otherwise rows can repeat or go missing between pages.
 */
export const SUPABASE_MAX_ROWS = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

export async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PageResult<T>,
  pageSize: number = SUPABASE_MAX_ROWS
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: rows, error };

    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  return { data: rows, error: null };
}

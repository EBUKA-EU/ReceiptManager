import { describe, expect, it, vi } from 'vitest';
import { fetchAllRows } from '@/lib/supabase/fetch-all';

/** Simulates PostgREST's .range(): returns rows from..to of `total`. */
function fakeTable(total: number) {
  return vi.fn(async (from: number, to: number) => ({
    data: Array.from(
      { length: Math.max(0, Math.min(to, total - 1) - from + 1) },
      (_, i) => from + i
    ),
    error: null,
  }));
}

describe('fetchAllRows', () => {
  it('reads past the 1000-row limit', async () => {
    const page = fakeTable(2500);

    const { data, error } = await fetchAllRows(page);

    expect(error).toBeNull();
    expect(data).toHaveLength(2500);
    expect(data[2499]).toBe(2499);
    expect(page.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('makes one extra request when the total is an exact multiple of the page', async () => {
    const page = fakeTable(2000);

    const { data } = await fetchAllRows(page);

    expect(data).toHaveLength(2000);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it('stops and reports the first error', async () => {
    const page = vi
      .fn()
      .mockResolvedValueOnce({ data: Array(1000).fill(1), error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'boom' } });

    const { data, error } = await fetchAllRows(page);

    expect(error).toEqual({ message: 'boom' });
    expect(data).toHaveLength(1000);
  });
});

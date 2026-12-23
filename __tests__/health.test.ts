// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({ limit: () => query(table) }),
    }),
  }),
}));

import { GET } from '@/app/api/health/route';

beforeEach(() => {
  query.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GET /api/health', () => {
  it('reads the database so the project counts as active', async () => {
    query.mockResolvedValue({ error: null });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok', database: 'ok' });
    expect(query).toHaveBeenCalledWith('plans');
  });

  it('reports a database problem without its details', async () => {
    query.mockResolvedValue({ error: { message: 'secret detail' } });

    const response = await GET();

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({ status: 'error', database: 'error' });
    expect(JSON.stringify(body)).not.toContain('secret detail');
  });
});

// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real Supabase client runs here; only the network is faked, because the
// client itself decides which replies count as errors.
vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://project.supabase.co',
  supabaseAnonKey: 'anon',
  supabaseServiceRoleKey: 'service',
}));

import { GET } from '@/app/api/health/route';

const fetchMock = vi.fn();

function reply(body: string | null, status: number, type = 'application/json') {
  fetchMock.mockImplementation(
    async () => new Response(body, { status, headers: { 'content-type': type } })
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/health', () => {
  it('reads the database so the project counts as active', async () => {
    reply('[{"id":"free"}]', 200);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok', database: 'ok' });
    expect(String(fetchMock.mock.calls[0][0])).toContain('/rest/v1/plans');
  });

  it.each([
    ['a database error', '{"message":"secret detail"}', 500, 'application/json'],
    ['a rejected key', '{"message":"secret detail"}', 401, 'application/json'],
    ['an empty 404 from a wrong address', null, 404, 'text/plain'],
    ['a web page from a wrong address', '<html>secret detail</html>', 404, 'text/html'],
    ['a web page sent as a success', '<html>secret detail</html>', 200, 'text/html'],
  ])('reports %s without its details', async (_name, body, status, type) => {
    reply(body, status, type);

    const response = await GET();

    expect(response.status).toBe(503);
    const payload = await response.json();
    expect(payload).toMatchObject({ status: 'error', database: 'error' });
    expect(JSON.stringify(payload)).not.toContain('secret detail');
  });
});

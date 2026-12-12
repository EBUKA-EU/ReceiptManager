// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const exchangeCodeForSession = vi.fn();

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({ auth: { exchangeCodeForSession } })),
}));

import { GET } from '@/app/auth/callback/route';

const ORIGIN = 'https://app.example.com';

function callback(next: string) {
  const url = new URL('/auth/callback', ORIGIN);
  url.searchParams.set('code', 'abc');
  url.searchParams.set('next', next);
  return GET(new NextRequest(url));
}

describe('GET /auth/callback', () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
  });

  it('redirects to a same-origin next path', async () => {
    const response = await callback('/reset-password');

    expect(response.headers.get('location')).toBe(`${ORIGIN}/reset-password`);
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc');
  });

  it.each(['//evil.com', '/\\evil.com', '/\t/evil.com', 'https://evil.com'])(
    'never redirects off-site for next=%j',
    async (next) => {
      const response = await callback(next);
      const location = new URL(response.headers.get('location') ?? '');

      expect(location.origin).toBe(ORIGIN);
      expect(location.pathname).toBe('/dashboard');
    }
  );
});

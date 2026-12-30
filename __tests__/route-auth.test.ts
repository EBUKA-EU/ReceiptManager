// @vitest-environment node
import { NextRequest, NextResponse } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

type CookieMethods = {
  getAll: () => Array<{ name: string; value: string }>;
  setAll: (cookies: Array<{ name: string; value: string; options: object }>) => void;
};
let cookieMethods: CookieMethods;

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: CookieMethods }) => {
    cookieMethods = options.cookies;
    return {};
  },
}));

import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';

describe('route auth helpers', () => {
  it('reads the session from the request', () => {
    const request = new NextRequest('https://app.example.com/api');
    request.cookies.set('sb-example-auth-token', 'old');
    createAuthedClient(request, NextResponse.next());

    expect(cookieMethods.getAll()).toMatchObject([{ name: 'sb-example-auth-token', value: 'old' }]);
  });

  it('sends every refreshed session cookie with the answer', async () => {
    const response = NextResponse.next();
    createAuthedClient(new NextRequest('https://app.example.com/api'), response);
    cookieMethods.setAll([
      { name: 'token.0', value: 'new-a', options: { path: '/', httpOnly: true } },
      { name: 'token.1', value: 'new-b', options: { path: '/' } },
    ]);

    const answer = jsonWithAuthCookies(response, { ok: true }, { status: 201 });

    expect(answer.status).toBe(201);
    expect(await answer.json()).toEqual({ ok: true });
    expect(answer.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^token\.0=new-a;.*HttpOnly/i),
      expect.stringMatching(/^token\.1=new-b;/),
    ]);
  });
});

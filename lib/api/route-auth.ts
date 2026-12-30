import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

// Shared by the API routes. Supabase can refresh the session while a route is
// running, and the new cookies must reach the browser or the user is signed
// out. A route therefore keeps one `response` to collect them, and sends its
// answers with `jsonWithAuthCookies`:
//
//   const response = NextResponse.next();
//   const supabase = createAuthedClient(request, response);
//   ...
//   return jsonWithAuthCookies(response, { data });

/** Supabase client acting as the signed-in user. Refreshed cookies go on `response`. */
export function createAuthedClient(request: NextRequest, response: NextResponse) {
  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });
}

/** Adds the cookies set on `from` to `to`. */
export function copyAuthCookies(from: NextResponse, to: NextResponse) {
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      to.headers.append(key, value);
    }
  });
}

/** JSON answer that carries any refreshed session cookies from `authResponse`. */
export function jsonWithAuthCookies(
  authResponse: NextResponse,
  body: unknown,
  init?: { status?: number }
) {
  const jsonResponse = NextResponse.json(body, init);
  copyAuthCookies(authResponse, jsonResponse);
  return jsonResponse;
}

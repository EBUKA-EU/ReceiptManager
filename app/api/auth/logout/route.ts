import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

// Session-tracking cookies owned by the app. Some of these are httpOnly, so the
// browser cannot clear them itself: logout must go through this route.
const APP_SESSION_COOKIES = [
  'rm_last_activity_at',
  'rm_remember_choice',
  'rm_ephemeral_session',
  'rm_recent_reauth_at',
];
const SUPABASE_AUTH_COOKIE_MATCH = /^sb-.*auth-token/;

/**
 * Signs the current device out and clears every session cookie, including the
 * httpOnly ones that client-side code cannot delete.
 */
export async function POST(request: NextRequest) {
  const response = NextResponse.json({ message: 'Signed out.' }, { status: 200 });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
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

  // 'local' ends only this device's session; other devices stay signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' });

  if (error) {
    // Still clear cookies below so the browser ends up signed out either way.
    console.error('Sign-out failed:', error);

    // signOut can bail out before removing its own cookies (e.g. when the
    // refresh token is already invalid), so remove them explicitly.
    request.cookies.getAll().forEach(({ name }) => {
      if (SUPABASE_AUTH_COOKIE_MATCH.test(name)) {
        response.cookies.set(name, '', { path: '/', maxAge: 0 });
      }
    });
  }

  APP_SESSION_COOKIES.forEach((name) => {
    response.cookies.set(name, '', { path: '/', maxAge: 0 });
  });

  return response;
}

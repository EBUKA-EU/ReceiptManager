// Route protection + session refresh via Supabase SSR.
//
// In Next.js 16, `proxy.ts` exporting `proxy` is the convention that replaced
// `middleware.ts`, so this runs before every request matched by `config` below.
// Page-level auth guards remain as a second line of defence.

import { type NextRequest, NextResponse } from 'next/server';
import { refreshApiActivity, updateSession } from '@/lib/supabase/proxy';

// These routes delete the activity cookie themselves; refreshing it here would
// add a conflicting Set-Cookie header to the same response.
const SESSION_ENDING_API_ROUTES = ['/api/auth/logout', '/api/account/delete'];

/**
 * Refreshes the Supabase session cookie and enforces route-level access rules.
 * Matched routes are checked on every request so sessions stay fresh.
 */
export async function proxy(request: NextRequest) {
  // API calls only count as activity; each route handler does its own auth.
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/')) {
    if (SESSION_ENDING_API_ROUTES.includes(pathname)) {
      return NextResponse.next();
    }
    return refreshApiActivity(request);
  }

  return updateSession(request);
}

// Paths that require session refresh and/or access control.
// Add new protected route prefixes here as the app grows.
export const config = {
  matcher: [
    '/dashboard/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/owner/:path*',
    '/login',
    '/signup',
    '/api/:path*',
  ],
};

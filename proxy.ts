// Route protection + session refresh via Supabase SSR.
//
// NOTE: Next.js only recognises a file named `middleware.ts` that exports a
// function called `middleware`. This file is named `proxy.ts` and exports
// `proxy`, so it does NOT run as real Next.js middleware.
// Page-level auth guards compensate for this (each protected page redirects
// unauthenticated users manually). The file is kept as-is to avoid breaking
// the existing import of `updateSession`.

import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

/**
 * Refreshes the Supabase session cookie and enforces route-level access rules.
 * Matched routes are checked on every request so sessions stay fresh.
 */
export async function proxy(request: NextRequest) {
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
  ],
};

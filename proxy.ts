// Route protection + session refresh via Supabase SSR.

import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Run on all page routes so inactivity timeout applies (sensitive + general).
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};

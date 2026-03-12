import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole } from '@/lib/supabase/roles';
import type { Database } from '@/lib/supabase/types';

const protectedPrefixes = ['/dashboard', '/profile', '/admin'];
const authPages = ['/login', '/signup'];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

        response = NextResponse.next({
          request,
        });

        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = authPages.some((authPage) => pathname === authPage);
  const rememberChoice = request.cookies.get('rm_remember_choice')?.value;
  const hasEphemeralSessionCookie = Boolean(request.cookies.get('rm_ephemeral_session')?.value);

  if (user && rememberChoice === '0' && !hasEphemeralSessionCookie) {
    await supabase.auth.signOut();

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('reason', 'session-ended');

    const redirectResponse = NextResponse.redirect(redirectUrl);
    redirectResponse.cookies.set('rm_remember_choice', '', { path: '/', maxAge: 0 });
    redirectResponse.cookies.set('rm_ephemeral_session', '', { path: '/', maxAge: 0 });
    return redirectResponse;
  }

  // Redirect unauthenticated users trying to access protected routes to the login page
  if (!user && isProtectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('next', pathname === '/admin' ? '/admin/dashboard' : pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Redirect authenticated users trying to access auth pages to the main dashboard.
  if (user && isAuthPage) {
    // Keep login/signup behavior consistent for all roles.
    const redirectUrl = request.nextUrl.clone();
    // Admins now reach admin area through UI navigation, not automatic auth redirect.
    redirectUrl.pathname = '/dashboard';
    // Clear stale next params to avoid carrying previous attempted destinations.
    redirectUrl.searchParams.delete('next');
    return NextResponse.redirect(redirectUrl);
  }

  // Admin users can access admin pages, but non-admin users cannot
  if (user && isProtectedRoute && pathname.startsWith('/admin')) {
    // Use shared role resolution so middleware and pages evaluate roles identically.
    const userRole = await resolveUserRole(supabase, user);

    if (userRole !== 'admin') {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

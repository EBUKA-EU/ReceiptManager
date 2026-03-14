import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import type { Database } from '@/lib/supabase/types';

const protectedPrefixes = ['/dashboard', '/profile', '/admin', '/owner'];
const sensitivePrefixes = ['/dashboard', '/profile', '/admin', '/owner'];
const authPages = ['/login', '/signup'];
const DEFAULT_INACTIVITY_TIMEOUT_SENSITIVE_MINUTES = 15;
const DEFAULT_INACTIVITY_TIMEOUT_GENERAL_MINUTES = 60;
const INACTIVITY_COOKIE_NAME = 'rm_last_activity_at';

function isRouteInPrefixes(pathname: string, prefixes: string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function copySetCookieHeaders(from: NextResponse, to: NextResponse) {
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      to.headers.append(key, value);
    }
  });
}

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
  const isProtectedRoute = isRouteInPrefixes(pathname, protectedPrefixes);
  const isAuthPage = authPages.some((authPage) => pathname === authPage);
  const rememberChoice = request.cookies.get('rm_remember_choice')?.value;
  const hasEphemeralSessionCookie = Boolean(request.cookies.get('rm_ephemeral_session')?.value);

  if (user && rememberChoice === '0' && !hasEphemeralSessionCookie) {
    await supabase.auth.signOut();

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('reason', 'session-ended');

    const redirectResponse = NextResponse.redirect(redirectUrl);
    copySetCookieHeaders(response, redirectResponse);
    redirectResponse.cookies.set('rm_remember_choice', '', { path: '/', maxAge: 0 });
    redirectResponse.cookies.set('rm_ephemeral_session', '', { path: '/', maxAge: 0 });
    redirectResponse.cookies.set(INACTIVITY_COOKIE_NAME, '', { path: '/', maxAge: 0 });
    return redirectResponse;
  }

  if (user) {
    const isSensitiveRoute = isRouteInPrefixes(pathname, sensitivePrefixes);
    const sensitiveValue = Number(process.env.INACTIVITY_TIMEOUT_MINUTES);
    const generalValue = Number(process.env.INACTIVITY_TIMEOUT_GENERAL_MINUTES);
    const timeoutMinutes = isSensitiveRoute
      ? Number.isFinite(sensitiveValue) && sensitiveValue > 0
        ? sensitiveValue
        : DEFAULT_INACTIVITY_TIMEOUT_SENSITIVE_MINUTES
      : Number.isFinite(generalValue) && generalValue > 0
        ? generalValue
        : DEFAULT_INACTIVITY_TIMEOUT_GENERAL_MINUTES;
    const timeoutMs = timeoutMinutes * 60 * 1000;

    const now = Date.now();
    const lastActivityRaw = request.cookies.get(INACTIVITY_COOKIE_NAME)?.value;
    const lastActivityMs = lastActivityRaw ? Number(lastActivityRaw) : NaN;

    if (Number.isFinite(lastActivityMs) && now - lastActivityMs > timeoutMs) {
      await supabase.auth.signOut();

      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('reason', 'inactive-timeout');

      const redirectResponse = NextResponse.redirect(redirectUrl);
      copySetCookieHeaders(response, redirectResponse);
      redirectResponse.cookies.set(INACTIVITY_COOKIE_NAME, '', { path: '/', maxAge: 0 });
      redirectResponse.cookies.set('rm_ephemeral_session', '', { path: '/', maxAge: 0 });
      return redirectResponse;
    }

    response.cookies.set(INACTIVITY_COOKIE_NAME, String(now), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  // Redirect unauthenticated users trying to access protected routes to the login page
  if (!user && isProtectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set(
      'next',
      pathname === '/admin'
        ? '/admin/dashboard'
        : pathname === '/owner'
          ? '/owner/dashboard'
          : pathname
    );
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

  // Admin/owner users can access admin pages, but regular users cannot
  if (user && isProtectedRoute && pathname.startsWith('/admin')) {
    // Use shared role resolution so middleware and pages evaluate roles identically.
    const userRole = await resolveUserRole(supabase, user);

    if (!isAdminOrOwner(userRole)) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  // Only owner users can access owner pages
  if (user && isProtectedRoute && pathname.startsWith('/owner')) {
    const userRole = await resolveUserRole(supabase, user);

    if (userRole !== 'owner') {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

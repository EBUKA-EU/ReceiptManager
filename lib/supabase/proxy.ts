import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import type { Database } from '@/lib/supabase/types';

const protectedPrefixes = ['/dashboard', '/profile', '/admin', '/owner'];
// Admin, owner and account pages get the short timeout; all other protected
// pages (receipts, dashboard home, activity) get the general one.
const sensitivePrefixes = [
  '/admin',
  '/owner',
  '/profile',
  '/dashboard/profile',
  '/dashboard/settings',
  '/dashboard/subscription',
  '/dashboard/critical-actions',
];
const authPages = ['/login', '/signup'];
const DEFAULT_INACTIVITY_TIMEOUT_SENSITIVE_MINUTES = 15;
const DEFAULT_INACTIVITY_TIMEOUT_GENERAL_MINUTES = 60;
const INACTIVITY_COOKIE_NAME = 'rm_last_activity_at';
const INACTIVITY_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const STALE_AUTH_COOKIE_MATCH = /^sb-.*auth-token/;

function isRouteInPrefixes(pathname: string, prefixes: string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function minutesFromEnv(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getSensitiveTimeoutMs() {
  return (
    minutesFromEnv(
      process.env.INACTIVITY_TIMEOUT_MINUTES,
      DEFAULT_INACTIVITY_TIMEOUT_SENSITIVE_MINUTES
    ) *
    60 *
    1000
  );
}

function getGeneralTimeoutMs() {
  return (
    minutesFromEnv(
      process.env.INACTIVITY_TIMEOUT_GENERAL_MINUTES,
      DEFAULT_INACTIVITY_TIMEOUT_GENERAL_MINUTES
    ) *
    60 *
    1000
  );
}

function setActivityCookie(response: NextResponse, now: number) {
  response.cookies.set(INACTIVITY_COOKIE_NAME, String(now), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: INACTIVITY_COOKIE_MAX_AGE_SECONDS,
  });
}

/**
 * Counts an API call as user activity without the cost of a Supabase auth
 * round-trip. The cookie is only refreshed while it is still within the
 * shortest (sensitive) window, so an API call can never revive a session that
 * has already timed out on any page. Page requests enforce the timeout itself.
 */
export function refreshApiActivity(request: NextRequest) {
  const response = NextResponse.next();
  const hasAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => STALE_AUTH_COOKIE_MATCH.test(name));
  const lastActivityMs = Number(request.cookies.get(INACTIVITY_COOKIE_NAME)?.value);
  const now = Date.now();

  if (
    hasAuthCookie &&
    Number.isFinite(lastActivityMs) &&
    lastActivityMs > 0 &&
    now - lastActivityMs <= getSensitiveTimeoutMs()
  ) {
    setActivityCookie(response, now);
  }

  return response;
}

function copySetCookieHeaders(from: NextResponse, to: NextResponse) {
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      to.headers.append(key, value);
    }
  });
}

function clearSupabaseAuthCookies(request: NextRequest, response: NextResponse) {
  request.cookies.getAll().forEach(({ name }) => {
    if (STALE_AUTH_COOKIE_MATCH.test(name)) {
      response.cookies.set(name, '', { path: '/', maxAge: 0 });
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
    error: authError,
  } = await supabase.auth.getUser();

  const hasInvalidRefreshToken = authError?.code === 'refresh_token_not_found';

  if (hasInvalidRefreshToken) {
    clearSupabaseAuthCookies(request, response);
  }

  const safeUser = hasInvalidRefreshToken ? null : user;

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute = isRouteInPrefixes(pathname, protectedPrefixes);
  const isAuthPage = authPages.some((authPage) => pathname === authPage);
  const rememberChoice = request.cookies.get('rm_remember_choice')?.value;
  const hasEphemeralSessionCookie = Boolean(request.cookies.get('rm_ephemeral_session')?.value);

  if (safeUser && rememberChoice === '0' && !hasEphemeralSessionCookie) {
    // 'local' ends only this device's session; the default would sign out every device.
    await supabase.auth.signOut({ scope: 'local' });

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

  if (safeUser) {
    const isSensitiveRoute = isRouteInPrefixes(pathname, sensitivePrefixes);
    const timeoutMs = isSensitiveRoute ? getSensitiveTimeoutMs() : getGeneralTimeoutMs();

    const now = Date.now();
    const lastActivityRaw = request.cookies.get(INACTIVITY_COOKIE_NAME)?.value;
    const lastActivityMs = lastActivityRaw ? Number(lastActivityRaw) : NaN;
    const lastSignInMs = safeUser.last_sign_in_at ? Date.parse(safeUser.last_sign_in_at) : NaN;
    // Activity recorded before the latest sign-in belongs to an earlier session
    // (e.g. a cookie left over from a previous logout), so a new login always
    // starts with a fresh inactivity window.
    const isActivityFromCurrentSession =
      Number.isFinite(lastActivityMs) &&
      (!Number.isFinite(lastSignInMs) || lastActivityMs >= lastSignInMs);

    if (isActivityFromCurrentSession && now - lastActivityMs > timeoutMs) {
      // 'local' ends only this device's session; the default would sign out every device.
      await supabase.auth.signOut({ scope: 'local' });

      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.search = '';
      redirectUrl.searchParams.set('reason', 'inactive-timeout');
      // Send the user back to where they were once they log in again.
      if (isProtectedRoute) {
        redirectUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
      }

      const redirectResponse = NextResponse.redirect(redirectUrl);
      copySetCookieHeaders(response, redirectResponse);
      redirectResponse.cookies.set(INACTIVITY_COOKIE_NAME, '', { path: '/', maxAge: 0 });
      redirectResponse.cookies.set('rm_ephemeral_session', '', { path: '/', maxAge: 0 });
      return redirectResponse;
    }

    setActivityCookie(response, now);
  }

  // Redirect unauthenticated users trying to access protected routes to the login page
  if (!safeUser && isProtectedRoute) {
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
  if (safeUser && isAuthPage) {
    // Keep login/signup behavior consistent for all roles.
    const redirectUrl = request.nextUrl.clone();
    // Admins now reach admin area through UI navigation, not automatic auth redirect.
    redirectUrl.pathname = '/dashboard';
    // Clear stale next params to avoid carrying previous attempted destinations.
    redirectUrl.searchParams.delete('next');
    return NextResponse.redirect(redirectUrl);
  }

  // Admin/owner users can access admin pages, but regular users cannot
  if (safeUser && isProtectedRoute && pathname.startsWith('/admin')) {
    // Use shared role resolution so middleware and pages evaluate roles identically.
    const userRole = await resolveUserRole(supabase, safeUser);

    if (!isAdminOrOwner(userRole)) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  // Only owner users can access owner pages
  if (safeUser && isProtectedRoute && pathname.startsWith('/owner')) {
    const userRole = await resolveUserRole(supabase, safeUser);

    if (userRole !== 'owner') {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

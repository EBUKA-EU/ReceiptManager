import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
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

  // Redirect unauthenticated users trying to access protected routes to the login page
  if (!user && isProtectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('next', pathname === '/admin' ? '/admin/dashboard' : pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Redirect authenticated users trying to access auth pages to the dashboard(login/signup)
  if (user && isAuthPage) {
    let userRole = user.app_metadata?.role;

    if (typeof userRole !== 'string') {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      userRole = profile?.role;
    }

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = userRole === 'admin' ? '/admin/dashboard' : '/dashboard';
    redirectUrl.searchParams.delete('next');
    return NextResponse.redirect(redirectUrl);
  }

  // Admin users can access admin pages, but non-admin users cannot
  if (user && isProtectedRoute && pathname.startsWith('/admin')) {
    let userRole = user.app_metadata?.role;

    if (typeof userRole !== 'string') {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      userRole = profile?.role;
    }

    if (userRole !== 'admin') {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/dashboard';
      redirectUrl.searchParams.delete('next');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

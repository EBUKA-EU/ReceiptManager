import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { getSafeRedirectPath } from '@/lib/security/safe-redirect';
import type { Database } from '@/lib/supabase/types';

/** Where to send someone whose emailed link could not sign them in. */
function failedLinkPath(next: string, reason: 'email-confirmed' | 'link-invalid') {
  // The reset page explains a failed link itself and offers a new one.
  return next === '/reset-password' ? next : `/login?reason=${reason}`;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  // Only same-origin paths: rejects `//evil.com`, `/\evil.com` and similar.
  const safeNext = getSafeRedirectPath(requestUrl.searchParams.get('next'));

  // Supabase only adds a code once it has accepted the link. Without one, the
  // link had expired or was already used.
  if (!code) {
    return NextResponse.redirect(new URL(failedLinkPath(safeNext, 'link-invalid'), request.url));
  }

  const response = NextResponse.redirect(new URL(safeNext, request.url));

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

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  // The link was accepted, so the email is confirmed, but this browser cannot
  // be signed in: usually because the link was opened on another device.
  if (error) {
    return NextResponse.redirect(new URL(failedLinkPath(safeNext, 'email-confirmed'), request.url));
  }

  return response;
}

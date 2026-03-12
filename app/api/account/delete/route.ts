import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

const REAUTH_COOKIE_NAME = 'rm_recent_reauth_at';
const DEFAULT_REAUTH_WINDOW_MINUTES = 5;

function createAuthedClient(request: NextRequest, response: NextResponse) {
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

export async function DELETE(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      {
        error: 'Unauthorized',
        message: 'You must be logged in to perform this action.',
      },
      { status: 401 }
    );
  }

  const configuredWindow = Number(process.env.REAUTH_WINDOW_MINUTES);
  const reauthWindowMinutes =
    Number.isFinite(configuredWindow) && configuredWindow > 0
      ? configuredWindow
      : DEFAULT_REAUTH_WINDOW_MINUTES;
  const reauthWindowMs = reauthWindowMinutes * 60 * 1000;

  const reauthCookieValue = request.cookies.get(REAUTH_COOKIE_NAME)?.value;
  const reauthAt = reauthCookieValue ? Number(reauthCookieValue) : NaN;

  if (!Number.isFinite(reauthAt) || Date.now() - reauthAt > reauthWindowMs) {
    return NextResponse.json(
      {
        error: 'Reauthentication Required',
        message: 'Please reauthenticate before performing this critical action.',
      },
      { status: 403 }
    );
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    return NextResponse.json(
      {
        error: 'Configuration Error',
        message: 'Service role key is missing on the server.',
      },
      { status: 500 }
    );
  }

  try {
    const adminClient = createClient<Database>(supabaseUrl, serviceRoleKey);

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);

    if (deleteError) {
      return NextResponse.json(
        {
          error: 'Account Delete Error',
          message: deleteError.message,
        },
        { status: 500 }
      );
    }

    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      console.error('Sign out after account deletion failed:', signOutError);
    }

    const jsonResponse = NextResponse.json(
      {
        message: 'Your account has been deleted.',
      },
      { status: 200 }
    );

    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        jsonResponse.headers.append(key, value);
      }
    });

    jsonResponse.cookies.set(REAUTH_COOKIE_NAME, '', { path: '/', maxAge: 0 });
    jsonResponse.cookies.set('rm_remember_choice', '', { path: '/', maxAge: 0 });
    jsonResponse.cookies.set('rm_ephemeral_session', '', { path: '/', maxAge: 0 });
    jsonResponse.cookies.set('rm_last_activity_at', '', { path: '/', maxAge: 0 });

    return jsonResponse;
  } catch (error) {
    console.error('Delete account failed:', error);

    return NextResponse.json(
      {
        error: 'Internal Server Error',
        message: 'Could not delete account right now. Please try again.',
      },
      { status: 500 }
    );
  }
}

import { createServerClient } from '@supabase/ssr';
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

export async function POST(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.json(
      {
        error: 'Unauthorized',
        message: 'You must be logged in to reauthenticate.',
      },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as { password?: string };
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password) {
      return NextResponse.json(
        {
          error: 'Bad Request',
          message: 'Password is required.',
        },
        { status: 400 }
      );
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password,
    });

    if (error) {
      return NextResponse.json(
        {
          error: 'Unauthorized',
          message: 'Password verification failed.',
        },
        { status: 401 }
      );
    }

    const configuredWindow = Number(process.env.REAUTH_WINDOW_MINUTES);
    const reauthWindowMinutes =
      Number.isFinite(configuredWindow) && configuredWindow > 0
        ? configuredWindow
        : DEFAULT_REAUTH_WINDOW_MINUTES;

    const jsonResponse = NextResponse.json(
      {
        message: 'Reauthentication successful.',
      },
      { status: 200 }
    );

    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        jsonResponse.headers.append(key, value);
      }
    });

    jsonResponse.cookies.set(REAUTH_COOKIE_NAME, String(Date.now()), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: reauthWindowMinutes * 60,
    });

    return jsonResponse;
  } catch (error) {
    console.error('Reauthentication failed:', error);

    return NextResponse.json(
      {
        error: 'Internal Server Error',
        message: 'Could not verify your identity right now. Please try again.',
      },
      { status: 500 }
    );
  }
}

import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import {
  REAUTH_COOKIE_NAME,
  createReauthToken,
  getReauthWindowMinutes,
} from '@/lib/security/reauth';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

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

  // Signs the confirmation cookie, so it cannot be made up by the browser.
  const signingKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!signingKey) {
    console.error('SUPABASE_SERVICE_ROLE_KEY is missing, so passwords cannot be confirmed.');
    return NextResponse.json(
      {
        error: 'Configuration Error',
        message: 'Could not verify your identity right now. Please try again.',
      },
      { status: 500 }
    );
  }

  try {
    const body = (await readJsonObject(request)) ?? {};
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

    jsonResponse.cookies.set(REAUTH_COOKIE_NAME, createReauthToken(user.id, signingKey), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: getReauthWindowMinutes() * 60,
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

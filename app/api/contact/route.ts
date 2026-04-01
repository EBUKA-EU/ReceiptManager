import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { sanitizeEmail, sanitizeProfileName, sanitizeStoredText } from '@/lib/security/sanitize';
import type { Database } from '@/lib/supabase/types';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ContactPayload = {
  name: string;
  email: string;
  message: string;
};

function validateContactPayload(payload: ContactPayload) {
  if (!payload.name || payload.name.length < 2 || payload.name.length > 100) {
    return 'Name must be between 2 and 100 characters.';
  }

  if (!payload.email || !emailPattern.test(payload.email) || payload.email.length > 254) {
    return 'Please enter a valid email address.';
  }

  if (!payload.message || payload.message.length < 10 || payload.message.length > 2000) {
    return 'Message must be between 10 and 2000 characters.';
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        {
          error: 'Configuration Error',
          message: 'Contact form storage settings are not configured on the server.',
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as Partial<ContactPayload>;

    // Sanitize and normalize all persisted text fields in one consistent pass.
    const payload: ContactPayload = {
      name: sanitizeProfileName(body.name),
      email: sanitizeEmail(body.email),
      // Preserve intentional line breaks in support messages while neutralizing markup.
      message: sanitizeStoredText(body.message, { maxLength: 2000, preserveNewlines: true }),
    };

    const validationError = validateContactPayload(payload);

    if (validationError) {
      return NextResponse.json(
        {
          error: 'Bad Request',
          message: validationError,
        },
        { status: 400 }
      );
    }

    const forwardedFor = request.headers.get('x-forwarded-for');
    const sourceIp = forwardedFor ? forwardedFor.split(',')[0]?.trim() : null;
    const userAgent = request.headers.get('user-agent');

    // Detect whether the sender is an authenticated user or a guest.
    // We use a proper NextResponse container so that Supabase can persist
    // refreshed session cookies (e.g. when the access token has expired but a
    // refresh token is present). Without this, auth.getUser() may return null
    // for recently-refreshed sessions, incorrectly treating them as guests.
    // Best-effort: failures silently fall back to null (guest treatment).
    let userId: string | null = null;
    const authResponse = NextResponse.next();
    try {
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (anonKey) {
        const authClient = createServerClient(supabaseUrl, anonKey, {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value, options }) => {
                authResponse.cookies.set(name, value, options);
              });
            },
          },
        });
        const {
          data: { user: authedUser },
        } = await authClient.auth.getUser();
        userId = authedUser?.id ?? null;
      }
    } catch {
      // Auth detection is best-effort — guest submissions continue unaffected.
    }

    const supabase = createClient<Database>(supabaseUrl, serviceRoleKey);

    const { error } = await supabase.from('contact_messages').insert({
      name: payload.name,
      email: payload.email,
      message: payload.message,
      source_ip: sourceIp || null,
      user_agent: userAgent,
      user_id: userId,
    });

    if (error) {
      return NextResponse.json(
        {
          error: 'Database Insert Error',
          message: error.message,
        },
        { status: 500 }
      );
    }

    // Merge any refreshed session cookies into the success response.
    const successResponse = NextResponse.json(
      { message: 'Message submitted successfully. We have received your request.' },
      { status: 200 }
    );
    authResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        successResponse.headers.append(key, value);
      }
    });
    return successResponse;
  } catch (error) {
    console.error('Contact form submission failed:', error);

    return NextResponse.json(
      {
        error: 'Internal Server Error',
        message: 'We could not submit your message right now. Please try again.',
      },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { readJsonObject } from '@/lib/api/read-json';
import { CONTACT_MESSAGE_MAX_LENGTH } from '@/lib/contact';
import { sanitizeStoredText } from '@/lib/security/sanitize';
import {
  checkContactRateLimit,
  CONTACT_COOLDOWN_MS,
  recordContactSubmission,
  releaseContactInFlight,
  resolveContactRateLimitKey,
} from '@/lib/security/contact-rate-limit';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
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

  if (payload.message.length < 10) {
    return 'Message must be at least 10 characters.';
  }

  if (payload.message.length > CONTACT_MESSAGE_MAX_LENGTH) {
    const [max, length] = [CONTACT_MESSAGE_MAX_LENGTH, payload.message.length].map((count) =>
      count.toLocaleString('en-CA')
    );
    return `Message can be up to ${max} characters. Yours has ${length}.`;
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!serviceRoleKey) {
      return NextResponse.json(
        {
          error: 'Configuration Error',
          message: 'Contact form storage settings are not configured on the server.',
        },
        { status: 500 }
      );
    }

    const body = (await readJsonObject(request)) ?? {};

    // Clean up the text without a length limit, so anything too long is refused
    // below instead of being cut short without the sender knowing.
    const payload: ContactPayload = {
      name: sanitizeStoredText(body.name),
      email: sanitizeStoredText(body.email, { lowerCase: true }),
      // Preserve intentional line breaks in support messages while neutralizing markup.
      message: sanitizeStoredText(body.message, { preserveNewlines: true }),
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
    // Best-effort: failures silently fall back to null (guest treatment).
    let userId: string | null = null;
    const authResponse = NextResponse.next();
    try {
      const authClient = createServerClient(supabaseUrl, supabaseAnonKey, {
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
    } catch {
      // Auth detection is best-effort — guest submissions continue unaffected.
    }

    // --- Rate limiting (5-minute cooldown) ---
    const requestIp = (request as NextRequest & { ip?: string | null }).ip ?? null;
    const resolvedSourceIp =
      sourceIp?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      requestIp?.trim() ||
      'anonymous-guest';
    const rateLimitKey = resolveContactRateLimitKey(userId, resolvedSourceIp);
    if (rateLimitKey) {
      const rateCheck = checkContactRateLimit(rateLimitKey);
      if (!rateCheck.allowed) {
        const retryAfterSeconds = Math.ceil((rateCheck.retryAfterMs ?? 0) / 1000);
        const rateLimitResponse = NextResponse.json(
          {
            error: 'Too Many Requests',
            message: `Please wait before sending another message.`,
            retryAfterMs: rateCheck.retryAfterMs,
          },
          { status: 429 }
        );
        rateLimitResponse.headers.set('Retry-After', String(retryAfterSeconds));
        authResponse.headers.forEach((value, key) => {
          if (key.toLowerCase() === 'set-cookie') {
            rateLimitResponse.headers.append(key, value);
          }
        });
        return rateLimitResponse;
      }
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
      if (rateLimitKey) {
        releaseContactInFlight(rateLimitKey);
      }
      const errorResponse = NextResponse.json(
        {
          error: 'Database Insert Error',
          message: error.message,
        },
        { status: 500 }
      );
      authResponse.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') {
          errorResponse.headers.append(key, value);
        }
      });
      return errorResponse;
    }

    // Record the successful submission so the cooldown starts.
    if (rateLimitKey) {
      recordContactSubmission(rateLimitKey);
    }

    // Merge any refreshed session cookies into the success response.
    const successResponse = NextResponse.json(
      {
        message: 'Message submitted successfully. We have received your request.',
        retryAfterMs: CONTACT_COOLDOWN_MS,
      },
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

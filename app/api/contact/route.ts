import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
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

    const supabase = createClient<Database>(supabaseUrl, serviceRoleKey);

    const { error } = await supabase.from('contact_messages').insert({
      name: payload.name,
      email: payload.email,
      message: payload.message,
      source_ip: sourceIp || null,
      user_agent: userAgent,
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

    return NextResponse.json(
      {
        message: 'Message submitted successfully. We have received your request.',
      },
      { status: 200 }
    );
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

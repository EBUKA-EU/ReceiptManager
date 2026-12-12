import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { answerDashboardQuestion } from '@/lib/ai/dashboard-assistant';
import { AI_CHATBOTS_ENABLED, AI_CHATBOT_DISABLED_MESSAGE } from '@/config/ai';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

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

function jsonWithAuthCookies(
  authResponse: NextResponse,
  body: unknown,
  init?: { status?: number }
) {
  const jsonResponse = NextResponse.json(body, init);
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      jsonResponse.headers.append(key, value);
    }
  });
  return jsonResponse;
}

export async function POST(request: NextRequest) {
  if (!AI_CHATBOTS_ENABLED) {
    return NextResponse.json(
      { error: 'Service Unavailable', message: AI_CHATBOT_DISABLED_MESSAGE },
      { status: 503 }
    );
  }

  const authResponse = NextResponse.next();
  const supabase = createAuthedClient(request, authResponse);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Unauthorized', message: 'Authentication required.' },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      message?: string;
      history?: ChatMessage[];
    };

    const message = body.message?.trim();
    const history = Array.isArray(body.history)
      ? body.history.filter(
          (entry): entry is ChatMessage =>
            (entry.role === 'user' || entry.role === 'assistant') &&
            typeof entry.content === 'string'
        )
      : [];

    if (!message) {
      return jsonWithAuthCookies(
        authResponse,
        { error: 'Bad Request', message: 'Message is required.' },
        { status: 400 }
      );
    }

    if (message.length > 1200) {
      return jsonWithAuthCookies(
        authResponse,
        { error: 'Bad Request', message: 'Message is too long.' },
        { status: 400 }
      );
    }

    const answer = await answerDashboardQuestion({
      supabase,
      userId: user.id,
      question: message,
      history,
    });

    return jsonWithAuthCookies(authResponse, { answer });
  } catch (error) {
    console.error('Dashboard assistant error:', error);
    return jsonWithAuthCookies(
      authResponse,
      {
        error: 'Assistant Error',
        message:
          error instanceof Error
            ? error.message
            : 'The dashboard assistant could not answer right now.',
      },
      { status: 500 }
    );
  }
}

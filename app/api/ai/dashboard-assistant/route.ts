import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { answerDashboardQuestion } from '@/lib/ai/dashboard-assistant';
import { AI_CHATBOTS_ENABLED, AI_CHATBOT_DISABLED_MESSAGE } from '@/config/ai';
import { readJsonObject } from '@/lib/api/read-json';
import { isAiServiceUnavailable } from '@/lib/ai/bedrock';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  checkChatRateLimit,
  sanitizeChatHistory,
} from '@/lib/ai/chat-guard';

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

  // Each question is a paid model call; limit how often one account can ask.
  const rateCheck = await checkChatRateLimit(`user:${user.id}`);
  if (!rateCheck.allowed) {
    const limited = jsonWithAuthCookies(
      authResponse,
      {
        error: 'Too Many Requests',
        message: 'Too many questions in a short time. Please try again in a few minutes.',
      },
      { status: 429 }
    );
    limited.headers.set('Retry-After', String(rateCheck.retryAfterSeconds));
    return limited;
  }

  try {
    const body = (await readJsonObject(request)) ?? {};

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const history = sanitizeChatHistory(body.history);

    if (!message) {
      return jsonWithAuthCookies(
        authResponse,
        { error: 'Bad Request', message: 'Message is required.' },
        { status: 400 }
      );
    }

    if (message.length > CHAT_MESSAGE_MAX_LENGTH) {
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
    // Log the details for us; do not send provider or database errors to the browser.
    console.error('Dashboard assistant error:', error);
    if (isAiServiceUnavailable(error)) {
      return jsonWithAuthCookies(
        authResponse,
        { error: 'Service Unavailable', message: AI_CHATBOT_DISABLED_MESSAGE },
        { status: 503 }
      );
    }
    return jsonWithAuthCookies(
      authResponse,
      {
        error: 'Assistant Error',
        message: 'The dashboard assistant could not answer right now.',
      },
      { status: 500 }
    );
  }
}

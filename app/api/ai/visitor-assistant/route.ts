import { NextRequest, NextResponse } from 'next/server';
import { answerVisitorQuestion } from '@/lib/ai/marketing-assistant';
import { AI_CHATBOTS_ENABLED, AI_CHATBOT_DISABLED_MESSAGE } from '@/config/ai';
import { readJsonObject } from '@/lib/api/read-json';
import { isAiServiceUnavailable } from '@/lib/ai/bedrock';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  checkChatRateLimit,
  getClientIp,
  sanitizeChatHistory,
} from '@/lib/ai/chat-guard';

export async function POST(request: NextRequest) {
  if (!AI_CHATBOTS_ENABLED) {
    return NextResponse.json(
      { error: 'Service Unavailable', message: AI_CHATBOT_DISABLED_MESSAGE },
      { status: 503 }
    );
  }

  // Anyone can call this endpoint and each call is a paid model request, so
  // limit how often one address can ask.
  const rateCheck = await checkChatRateLimit(`visitor:${getClientIp(request.headers)}`);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: 'Too Many Requests',
        message: 'Too many questions in a short time. Please try again in a few minutes.',
      },
      { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await readJsonObject(request)) ?? {};

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const history = sanitizeChatHistory(body.history);

    if (!message) {
      return NextResponse.json(
        { error: 'Bad Request', message: 'Message is required.' },
        { status: 400 }
      );
    }

    if (message.length > CHAT_MESSAGE_MAX_LENGTH) {
      return NextResponse.json(
        { error: 'Bad Request', message: 'Message is too long.' },
        { status: 400 }
      );
    }

    const answer = await answerVisitorQuestion({
      question: message,
      history,
    });

    return NextResponse.json({ answer });
  } catch (error) {
    // Log the details for us; do not send provider errors to the browser.
    console.error('Visitor assistant error:', error);
    if (isAiServiceUnavailable(error)) {
      return NextResponse.json(
        { error: 'Service Unavailable', message: AI_CHATBOT_DISABLED_MESSAGE },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error: 'Assistant Error',
        message: 'The visitor assistant could not answer right now.',
      },
      { status: 500 }
    );
  }
}

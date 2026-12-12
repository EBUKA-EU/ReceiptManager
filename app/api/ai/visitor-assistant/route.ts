import { NextRequest, NextResponse } from 'next/server';
import { answerVisitorQuestion } from '@/lib/ai/marketing-assistant';
import { AI_CHATBOTS_ENABLED, AI_CHATBOT_DISABLED_MESSAGE } from '@/config/ai';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export async function POST(request: NextRequest) {
  if (!AI_CHATBOTS_ENABLED) {
    return NextResponse.json(
      { error: 'Service Unavailable', message: AI_CHATBOT_DISABLED_MESSAGE },
      { status: 503 }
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
      return NextResponse.json(
        { error: 'Bad Request', message: 'Message is required.' },
        { status: 400 }
      );
    }

    if (message.length > 1200) {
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
    console.error('Visitor assistant error:', error);
    return NextResponse.json(
      {
        error: 'Assistant Error',
        message:
          error instanceof Error
            ? error.message
            : 'The visitor assistant could not answer right now.',
      },
      { status: 500 }
    );
  }
}

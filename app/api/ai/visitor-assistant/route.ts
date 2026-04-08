import { NextRequest, NextResponse } from 'next/server';
import { answerVisitorQuestion } from '@/lib/ai/marketing-assistant';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export async function POST(request: NextRequest) {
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

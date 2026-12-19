// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  CHAT_HISTORY_MAX_ENTRIES,
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_RATE_LIMIT_MAX_REQUESTS,
  CHAT_RATE_LIMIT_WINDOW_MS,
  checkChatRateLimit,
  getClientIp,
  resetChatRateLimitForTests,
  sanitizeChatHistory,
} from '@/lib/ai/chat-guard';

const answerVisitorQuestion = vi.fn();

vi.mock('@/config/ai', () => ({
  AI_CHATBOTS_ENABLED: true,
  AI_CHATBOT_DISABLED_MESSAGE: 'off',
}));

vi.mock('@/lib/ai/marketing-assistant', () => ({
  answerVisitorQuestion: (...args: unknown[]) => answerVisitorQuestion(...args),
}));

import { POST } from '@/app/api/ai/visitor-assistant/route';

function ask(ip: string, body: unknown = { message: 'What plans do you have?' }) {
  return POST(
    new NextRequest('https://app.example.com/api/ai/visitor-assistant', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  resetChatRateLimitForTests();
  answerVisitorQuestion.mockReset();
  answerVisitorQuestion.mockResolvedValue('We have Free, Pro and Business.');
});

describe('sanitizeChatHistory', () => {
  it('drops malformed entries instead of throwing', () => {
    expect(
      sanitizeChatHistory([null, 'text', { role: 'system', content: 'x' }, { role: 'user' }])
    ).toEqual([]);
    expect(sanitizeChatHistory('not an array')).toEqual([]);
  });

  it('keeps only the latest entries and cuts long content', () => {
    const history = Array.from({ length: 20 }, (_, i) => ({
      role: 'user' as const,
      content: `${i}`.padEnd(5000, 'x'),
    }));
    const result = sanitizeChatHistory(history);

    expect(result).toHaveLength(CHAT_HISTORY_MAX_ENTRIES);
    expect(result[0].content.startsWith('12')).toBe(true);
    expect(result.every((entry) => entry.content.length === CHAT_MESSAGE_MAX_LENGTH)).toBe(true);
  });
});

describe('checkChatRateLimit', () => {
  it('blocks after the limit and allows again once the window passes', () => {
    const start = 1_000_000;
    for (let i = 0; i < CHAT_RATE_LIMIT_MAX_REQUESTS; i += 1) {
      expect(checkChatRateLimit('k', start + i).allowed).toBe(true);
    }

    const blocked = checkChatRateLimit('k', start + 100);
    expect(blocked.allowed).toBe(false);
    expect(checkChatRateLimit('other', start + 100).allowed).toBe(true);
    expect(checkChatRateLimit('k', start + CHAT_RATE_LIMIT_WINDOW_MS + 1).allowed).toBe(true);
  });
});

describe('getClientIp', () => {
  it('uses the first forwarded address', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4');
    expect(getClientIp(new Headers())).toBe('unknown');
  });
});

describe('POST /api/ai/visitor-assistant', () => {
  it('rate limits one address without affecting another', async () => {
    for (let i = 0; i < CHAT_RATE_LIMIT_MAX_REQUESTS; i += 1) {
      expect((await ask('9.9.9.9')).status).toBe(200);
    }

    const limited = await ask('9.9.9.9');
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    expect(answerVisitorQuestion).toHaveBeenCalledTimes(CHAT_RATE_LIMIT_MAX_REQUESTS);

    expect((await ask('8.8.8.8')).status).toBe(200);
  });

  it('does not send provider error details to the browser', async () => {
    answerVisitorQuestion.mockRejectedValue(new Error('401 invalid api key sk-secret'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await ask('7.7.7.7');
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('sk-secret');
  });

  it('passes a trimmed history to the assistant', async () => {
    await ask('6.6.6.6', {
      message: 'hi',
      history: [null, { role: 'user', content: 'a'.repeat(5000) }],
    });

    expect(answerVisitorQuestion).toHaveBeenCalledWith({
      question: 'hi',
      history: [{ role: 'user', content: 'a'.repeat(CHAT_MESSAGE_MAX_LENGTH) }],
    });
  });
});

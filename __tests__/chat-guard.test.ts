// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BedrockDailyQuotaError } from '@/lib/ai/bedrock';
import { NextRequest } from 'next/server';
import {
  CHAT_HISTORY_MAX_ENTRIES,
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_RATE_LIMIT_MAX_REQUESTS,
  getClientIp,
  sanitizeChatHistory,
} from '@/lib/ai/chat-guard';
import { resetLocalRateLimitsForTests } from '@/lib/security/shared-rate-limit';

const answerVisitorQuestion = vi.fn();

// No database here, so the limits fall back to the in-memory count.
vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => {
    throw new Error('no database in this test');
  },
}));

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
  resetLocalRateLimitsForTests();
  vi.spyOn(console, 'error').mockImplementation(() => {});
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

  it('says the assistant is unavailable when AWS is', async () => {
    answerVisitorQuestion.mockRejectedValue(new BedrockDailyQuotaError(null));

    const response = await ask('8.8.8.8');

    expect(response.status).toBe(503);
    expect((await response.json()).message).toBe('off');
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

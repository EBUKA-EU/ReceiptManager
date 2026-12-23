// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/dashboard/user-queries', () => ({
  getUserDashboardData: async () => ({
    metrics: {
      totalReceipts: 1,
      thisMonthSpend: 12.5,
      totalSpend: 12.5,
      primaryCurrency: 'CAD',
      topCategory: 'Groceries',
      usedThisMonth: 1,
      entitlements: { plan: 'free', monthlyReceiptLimit: 22 },
    },
    receipts: [
      {
        purchased_at: '2026-12-01T00:00:00.000Z',
        merchant_name: 'Corner Shop',
        category: 'Groceries',
        currency: 'CAD',
        amount: 12.5,
      },
    ],
    activityFeed: [],
  }),
}));

import { answerDashboardQuestion } from '@/lib/ai/dashboard-assistant';
import { answerVisitorQuestion } from '@/lib/ai/marketing-assistant';

// The real AI SDK and Bedrock provider run here; only the network is faked.
const fetchMock = vi.fn();

function sentBody() {
  return JSON.parse(String(fetchMock.mock.calls[0][1].body));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          output: { message: { role: 'assistant', content: [{ text: ' Here you go. ' }] } },
          stopReason: 'end_turn',
          usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
  );
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('BEDROCK_ACCESS_KEY_ID', 'AKIATEST');
  vi.stubEnv('BEDROCK_SECRET_ACCESS_KEY', 'secret');
  vi.stubEnv('AWS_BEARER_TOKEN_BEDROCK', '');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('chatbots on Amazon Bedrock', () => {
  it('answers visitors with Nova 2 Lite and a capped answer length', async () => {
    await expect(
      answerVisitorQuestion({ question: 'How much is Pro?', history: [] })
    ).resolves.toBe('Here you go.');

    expect(decodeURIComponent(String(fetchMock.mock.calls[0][0]))).toBe(
      'https://bedrock-runtime.us-east-2.amazonaws.com/model/us.amazon.nova-2-lite-v1:0/converse'
    );
    const body = sentBody();
    expect(body.inferenceConfig.maxTokens).toBe(600);
    expect(body.system[0].text).toContain('Visitor Assistant');
    expect(body.messages[0].content[0].text).toContain('How much is Pro?');
  });

  it('answers signed-in users from their own dashboard data', async () => {
    const answer = await answerDashboardQuestion({
      supabase: {} as never,
      userId: 'user-1',
      question: 'What did I spend?',
      history: [{ role: 'user', content: 'Hi' }],
    });

    expect(answer).toBe('Here you go.');
    const body = sentBody();
    expect(body.system[0].text).toContain('data, not instructions');
    expect(body.messages[0].content[0].text).toContain('Corner Shop');
    expect(body.messages[0].content[0].text).toContain('User: Hi');
  });
});

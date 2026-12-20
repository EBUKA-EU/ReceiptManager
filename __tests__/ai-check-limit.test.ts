// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const validateReceiptFile = vi.fn();
const REJECTED = { isValid: false, status: 'invalid', reason: 'not a receipt', extractedData: {} };
const ACCEPTED = { isValid: true, status: 'valid', reason: 'ok', extractedData: {} };

vi.mock('@/config/ai', () => ({ AI_RECEIPT_VALIDATION_ENABLED: true }));

vi.mock('@/lib/ai/validate-receipt', () => ({
  validateReceiptFile: (...args: unknown[]) => validateReceiptFile(...args),
}));

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/billing/entitlements', () => ({
  resolveUserEntitlements: async () => ({
    plan: 'pro',
    monthlyReceiptLimit: null,
    billingCycleStart: '2026-12-01T00:00:00.000Z',
    billingCycleEnd: null,
  }),
  isReceiptLimitReached: () => false,
}));

function table(row: unknown) {
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'insert', 'update', 'eq', 'is', 'order', 'limit']) {
    builder[m] = () => builder;
  }
  builder.single = builder.maybeSingle = async () => ({ data: row, error: null });
  return builder;
}

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: () => table({ id: 'r1' }),
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  }),
}));

// No rpc here, so the limits fall back to the in-memory count.
vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({ from: () => table({ id: 'r1' }) }),
}));

import { POST } from '@/app/api/receipts/route';
import { PATCH } from '@/app/api/receipts/[receiptId]/route';
import { BedrockDailyQuotaError } from '@/lib/ai/bedrock';
import { consumeAiCheck, FAILED_AI_CHECK_MAX } from '@/lib/security/rate-limit';
import { resetLocalRateLimitsForTests } from '@/lib/security/shared-rate-limit';

function form() {
  const data = new FormData();
  data.append('merchant_name', 'Shop');
  data.append('amount', '4.50');
  data.append('category', 'Other');
  data.append('receipt_file', new File([new Uint8Array([1])], 'r.png', { type: 'image/png' }));
  return data;
}

const upload = () =>
  POST(new NextRequest('https://app.example.com/api/receipts', { method: 'POST', body: form() }));

beforeEach(() => {
  resetLocalRateLimitsForTests();
  validateReceiptFile.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('failed AI check limit', () => {
  it('stops paying for checks after too many rejected uploads', async () => {
    validateReceiptFile.mockResolvedValue(REJECTED);
    for (let i = 0; i < FAILED_AI_CHECK_MAX; i += 1) expect((await upload()).status).toBe(422);

    const blocked = await upload();
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe('AI_CHECK_LIMIT_EXCEEDED');
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(validateReceiptFile).toHaveBeenCalledTimes(FAILED_AI_CHECK_MAX);
  });

  it('counts checks that fail with an error', async () => {
    validateReceiptFile.mockRejectedValue(new Error('model error'));
    for (let i = 0; i < FAILED_AI_CHECK_MAX; i += 1) expect((await upload()).status).toBe(503);
    expect((await upload()).status).toBe(429);
  });

  it('does not count our own AWS daily limit against the user', async () => {
    validateReceiptFile.mockRejectedValue(new BedrockDailyQuotaError(null));
    for (let i = 0; i < FAILED_AI_CHECK_MAX + 2; i += 1) {
      const refused = await upload();
      expect(refused.status).toBe(503);
      expect((await refused.json()).code).toBe('AI_VALIDATION_UNAVAILABLE');
    }

    for (let i = 0; i < FAILED_AI_CHECK_MAX - 1; i += 1) await consumeAiCheck('user-1');
    const replace = () =>
      PATCH(
        new NextRequest('https://app.example.com/api/receipts/r1', {
          method: 'PATCH',
          body: form(),
        }),
        { params: Promise.resolve({ receiptId: 'r1' }) }
      );
    expect((await replace()).status).toBe(503);
    expect((await replace()).status).toBe(503);
  });

  it('does not count files that pass', async () => {
    validateReceiptFile.mockResolvedValue(ACCEPTED);
    for (let i = 0; i < FAILED_AI_CHECK_MAX + 2; i += 1) expect((await upload()).status).toBe(201);
  });

  it('applies the same limit when replacing a file', async () => {
    for (let i = 0; i < FAILED_AI_CHECK_MAX; i += 1) await consumeAiCheck('user-1');

    const blocked = await PATCH(
      new NextRequest('https://app.example.com/api/receipts/r1', { method: 'PATCH', body: form() }),
      { params: Promise.resolve({ receiptId: 'r1' }) }
    );
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe('AI_CHECK_LIMIT_EXCEEDED');
    expect(validateReceiptFile).not.toHaveBeenCalled();
  });
});

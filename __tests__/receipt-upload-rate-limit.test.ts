// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// ---------------------------------------------------------------------------
// Fake Supabase client
// ---------------------------------------------------------------------------

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number };

const state = {
  userId: 'user-1',
  lastReceiptCreatedAt: null as string | null,
  upload: vi.fn<() => Promise<Result>>(),
  insert: vi.fn<() => Promise<Result>>(),
  inserted: null as Record<string, unknown> | null,
};

/** A chainable query whose terminal calls resolve to `result`. */
function query(result: () => Promise<Result> | Result) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'gte', 'lt', 'order', 'limit', 'is', 'insert']) {
    builder[method] = () => builder;
  }
  builder.maybeSingle = async () => result();
  builder.single = async () => result();
  builder.then = (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result()).then(resolve, reject);
  return builder;
}

function fakeClient() {
  return {
    auth: {
      getUser: async () => ({ data: { user: { id: state.userId, email: 'a@example.com' } } }),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return query(() => ({ data: { full_name: 'Test User', role: 'user' }, error: null }));
      }
      // The cooldown reads the upload record, not the receipts. The receipt
      // insert goes through the service role client (mocked below).
      const builder = query(() => ({
        data:
          table === 'receipt_uploads' && state.lastReceiptCreatedAt
            ? { created_at: state.lastReceiptCreatedAt }
            : null,
        error: null,
      }));
      builder.insert = () => {
        throw new Error('receipts must be inserted with the service role client');
      };
      return builder;
    },
    storage: {
      from: () => ({
        upload: () => state.upload(),
        remove: async () => ({ error: null }),
      }),
    },
  };
}

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => fakeClient()),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => fakeClient()),
}));

vi.mock('@/lib/supabase/admin', () => ({
  // receipts: the create route inserts with the service role; other tables
  // (audit_logs) only need a successful insert.
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      insert: (values: Record<string, unknown>) =>
        table === 'receipts'
          ? ((state.inserted = values), { select: () => ({ single: () => state.insert() }) })
          : Promise.resolve({ error: null }),
    }),
  }),
}));

vi.mock('@/lib/ai/validate-receipt', () => ({ validateReceiptFile: vi.fn() }));
// These tests cover limits and locks, not the AI check, so keep it off here.
vi.mock('@/config/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/config/ai')>()),
  AI_RECEIPT_VALIDATION_ENABLED: false,
}));

vi.mock('@/lib/billing/entitlements', () => ({
  resolveUserEntitlements: vi.fn(async () => ({
    plan: 'free',
    monthlyReceiptLimit: null,
    billingCycleStart: '2026-12-01T00:00:00.000Z',
    billingCycleEnd: null,
  })),
  isReceiptLimitReached: () => false,
}));

import { POST } from '@/app/api/receipts/route';
import { GET as getCooldown } from '@/app/api/receipts/cooldown/route';
import {
  getCooldownRemainingMs,
  IN_FLIGHT_LOCK_TTL_MS,
  recordBlockedAttempt,
  releaseInFlight,
  tryAcquireInFlight,
} from '@/lib/security/rate-limit';

function createRequest(fields: Partial<Record<string, string>> = {}) {
  const form = new FormData();
  const values = {
    merchant_name: 'Coffee Shop',
    amount: '4.50',
    category: 'Food & Dining',
    purchased_at: '2026-12-18',
    ...fields,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) form.append(key, value);
  }
  form.append(
    'receipt_file',
    new File([new Uint8Array([1, 2, 3])], 'r.png', { type: 'image/png' })
  );

  return new NextRequest('https://app.example.com/api/receipts', { method: 'POST', body: form });
}

let userCounter = 0;

beforeEach(() => {
  // A fresh user per test keeps the in-memory lock and counters independent.
  userCounter += 1;
  state.userId = `user-${userCounter}`;
  state.lastReceiptCreatedAt = null;
  state.upload.mockReset().mockResolvedValue({ error: null });
  state.insert.mockReset().mockResolvedValue({
    data: { id: 'r1', merchant_name: 'Coffee Shop', amount: 4.5, receipt_image_url: 'x' },
    error: null,
  });
});

describe('POST /api/receipts upload lock', () => {
  it('releases the lock after a rejected request so the next one can proceed', async () => {
    const bad = await POST(createRequest({ merchant_name: '' }));
    expect(bad.status).toBe(400);

    const good = await POST(createRequest());
    expect(good.status).toBe(201);
  });

  it.each([
    ['amount', { amount: '-1' }],
    ['category', { category: '' }],
    ['date', { purchased_at: 'not-a-date' }],
  ])('releases the lock after an invalid %s', async (_label, fields) => {
    expect((await POST(createRequest(fields))).status).toBe(400);
    expect((await POST(createRequest())).status).toBe(201);
  });

  it('releases the lock when the storage upload fails', async () => {
    state.upload.mockResolvedValueOnce({ error: { message: 'storage down' } });
    expect((await POST(createRequest())).status).toBe(500);

    expect((await POST(createRequest())).status).toBe(201);
  });

  it('releases the lock when an unexpected error is thrown', async () => {
    state.upload.mockRejectedValueOnce(new Error('network'));
    expect((await POST(createRequest())).status).toBe(500);

    expect((await POST(createRequest())).status).toBe(201);
  });

  it('rejects a second upload while the first is still running', async () => {
    let finishUpload!: (value: Result) => void;
    state.upload.mockReturnValueOnce(new Promise<Result>((resolve) => (finishUpload = resolve)));

    const first = POST(createRequest());
    // Let the first request reach the storage upload.
    await vi.waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));

    const second = await POST(createRequest());
    expect(second.status).toBe(409);
    expect((await second.json()).code).toBe('UPLOAD_IN_PROGRESS');

    finishUpload({ error: null });
    expect((await first).status).toBe(201);
  });
});

describe('POST /api/receipts cooldown', () => {
  it('blocks a new upload until the cooldown since the last saved receipt has passed', async () => {
    state.lastReceiptCreatedAt = new Date(Date.now() - 30_000).toISOString();

    const response = await POST(createRequest());
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.code).toBe('RATE_LIMIT_EXCEEDED');
    // Free plan: 2 minutes minus the 30 seconds already waited.
    expect(body.retry_after_ms).toBeGreaterThan(85_000);
    expect(body.retry_after_ms).toBeLessThanOrEqual(90_000);
    expect(state.upload).not.toHaveBeenCalled();
  });

  it('allows an upload once the cooldown has passed', async () => {
    state.lastReceiptCreatedAt = new Date(Date.now() - 121_000).toISOString();

    expect((await POST(createRequest())).status).toBe(201);
    expect(state.inserted).toMatchObject({ currency: 'CAD' });
  });

  it('does not start a cooldown when the upload fails', async () => {
    state.insert.mockResolvedValueOnce({ data: null, error: { message: 'insert failed' } });
    expect((await POST(createRequest())).status).toBe(500);

    // No receipt was saved, so the user can try again straight away.
    expect((await POST(createRequest())).status).toBe(201);
  });
});

describe('GET /api/receipts/cooldown', () => {
  it('reports the time left from the last saved receipt', async () => {
    state.lastReceiptCreatedAt = new Date(Date.now() - 60_000).toISOString();

    const body = await (await getCooldown()).json();

    expect(body.retry_after_ms).toBeGreaterThan(55_000);
    expect(body.retry_after_ms).toBeLessThanOrEqual(60_000);
  });

  it('reports zero when the user has no recent receipt', async () => {
    const body = await (await getCooldown()).json();

    expect(body.retry_after_ms).toBe(0);
  });
});

describe('rate-limit helpers', () => {
  const now = Date.parse('2026-12-18T12:00:00.000Z');

  it('computes the cooldown left per plan', () => {
    const tenSecondsAgo = new Date(now - 10_000).toISOString();

    expect(getCooldownRemainingMs(tenSecondsAgo, 'free', now)).toBe(110_000);
    expect(getCooldownRemainingMs(tenSecondsAgo, 'pro', now)).toBe(50_000);
    expect(getCooldownRemainingMs(null, 'free', now)).toBe(0);
    expect(getCooldownRemainingMs('garbage', 'free', now)).toBe(0);
  });

  it('never reports more than one window for a timestamp in the future', () => {
    const inFuture = new Date(now + 10 * 60_000).toISOString();

    expect(getCooldownRemainingMs(inFuture, 'free', now)).toBe(120_000);
  });

  it('treats an in-flight lock older than its TTL as stale', () => {
    expect(tryAcquireInFlight('lock-user', now)).toBe(true);
    expect(tryAcquireInFlight('lock-user', now + 1_000)).toBe(false);
    expect(tryAcquireInFlight('lock-user', now + IN_FLIGHT_LOCK_TTL_MS)).toBe(true);
    releaseInFlight('lock-user');
  });

  it('flags abuse after three blocked attempts in one window', () => {
    expect(recordBlockedAttempt('abuse-user', 'free', now)).toBe(false);
    expect(recordBlockedAttempt('abuse-user', 'free', now + 1_000)).toBe(false);
    expect(recordBlockedAttempt('abuse-user', 'free', now + 2_000)).toBe(true);
    // A new window starts the count again.
    expect(recordBlockedAttempt('abuse-user', 'free', now + 200_000)).toBe(false);
  });
});

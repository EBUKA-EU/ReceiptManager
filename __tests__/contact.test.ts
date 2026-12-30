// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTACT_MESSAGE_MAX_LENGTH } from '@/lib/contact';

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
vi.mock('@supabase/ssr', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createServerClient: () => createFakeClient('user') };
});
vi.mock('@supabase/supabase-js', async () => {
  const { createFakeClient } = await import('./helpers/fake-supabase');
  return { createClient: () => createFakeClient('service') };
});

import { POST } from '@/app/api/contact/route';
import { fake, resetFake } from './helpers/fake-supabase';

const VALID = { name: 'Una User', email: 'una@example.test', message: 'Hello, I need some help.' };

let visitor = 0;
/** Each test is a new visitor, because the waiting time is kept per address. */
function send(body: unknown = VALID, ip = `10.0.0.${visitor}`) {
  return POST(
    new NextRequest('https://app.example.com/api/contact', {
      method: 'POST',
      headers: { 'x-forwarded-for': `${ip}, 172.16.0.1`, 'user-agent': 'test-browser' },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  visitor += 1;
  resetFake();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/contact', () => {
  it('saves a message from a visitor', async () => {
    const response = await send();

    expect(response.status).toBe(200);
    expect(fake.writes).toEqual([
      {
        client: 'service',
        table: 'contact_messages',
        op: 'insert',
        values: {
          ...VALID,
          source_ip: `10.0.0.${visitor}`,
          user_agent: 'test-browser',
          user_id: null,
        },
      },
    ]);
  });

  it('links the message to a signed-in user, whatever the request claims', async () => {
    fake.user = { id: `user-${visitor}` };
    await send({ ...VALID, user_id: 'someone-else', status: 'resolved' });

    expect(fake.writes[0].values.user_id).toBe(`user-${visitor}`);
    expect(fake.writes[0].values).not.toHaveProperty('status');
  });

  it.each([
    ['name', { name: 'A' }],
    ['name', { name: undefined }],
    ['email', { email: 'not-an-email' }],
    ['email', { email: undefined }],
    ['message', { message: 'Too short' }],
    ['message', { message: '   '.repeat(10) }],
  ])('refuses a bad %s (%j)', async (_field, change) => {
    expect((await send({ ...VALID, ...change })).status).toBe(400);
    expect(fake.writes).toEqual([]);

    // A refused message does not start the waiting time.
    expect((await send()).status).toBe(200);
  });

  it('refuses a message that is too long instead of cutting it short', async () => {
    const response = await send({ ...VALID, message: 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH + 1) });

    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain('2,001');
    expect(fake.writes).toEqual([]);
  });

  it('saves a message of exactly the longest length in full', async () => {
    const message = 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH);

    expect((await send({ ...VALID, message })).status).toBe(200);
    expect(fake.writes[0].values.message).toBe(message);
  });

  it('refuses a name or email that is too long, which would be saved wrong', async () => {
    const name = await send({ ...VALID, name: 'x'.repeat(101) });
    const email = await send({ ...VALID, email: `a@${'x'.repeat(260)}.example.test` });

    expect([name.status, email.status]).toEqual([400, 400]);
    expect(fake.writes).toEqual([]);
  });

  it.each(['{broken', 'null', '[]'])('answers 400 to a badly formed request (%j)', async (body) => {
    const request = new NextRequest('https://app.example.com/api/contact', {
      method: 'POST',
      body,
    });
    expect((await POST(request)).status).toBe(400);
  });

  it('makes the same visitor wait, but not others', async () => {
    expect((await send()).status).toBe(200);

    const second = await send();
    expect(second.status).toBe(429);
    expect(Number(second.headers.get('Retry-After'))).toBeGreaterThan(290);
    expect((await second.json()).retryAfterMs).toBeGreaterThan(290_000);

    expect((await send(VALID, `10.0.1.${visitor}`)).status).toBe(200);
    expect(fake.writes).toHaveLength(2);
  });

  it('makes a signed-in user wait even from another address', async () => {
    fake.user = { id: `user-${visitor}` };
    expect((await send()).status).toBe(200);
    expect((await send(VALID, `10.0.1.${visitor}`)).status).toBe(429);
  });

  it('can be retried straight away when saving fails', async () => {
    fake.failing.add('contact_messages.insert');
    expect((await send()).status).toBe(500);

    fake.failing.clear();
    expect((await send()).status).toBe(200);
  });

  it('reports a missing server key', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    expect((await send()).status).toBe(500);
    expect(fake.writes).toEqual([]);
  });
});

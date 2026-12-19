// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const userUpdates: Record<string, unknown>[] = [];
const serviceUpdates: Record<string, unknown>[] = [];

function updateChain(sink: Record<string, unknown>[]) {
  return (values: Record<string, unknown>) => {
    sink.push(values);
    const builder: Record<string, unknown> = {};
    for (const m of ['eq', 'is', 'select']) builder[m] = () => builder;
    builder.maybeSingle = async () => ({ data: { id: 'r1' }, error: null });
    return builder;
  };
}

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/ai/validate-receipt', () => ({ validateReceiptFile: vi.fn() }));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: () => {
      const read: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is']) read[m] = () => read;
      read.maybeSingle = async () => ({
        data: { id: 'r1', receipt_image_url: 'user-1/old.png' },
        error: null,
      });
      read.update = updateChain(userUpdates);
      return read;
    },
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: () => ({ update: updateChain(serviceUpdates) }),
  }),
}));

import { PATCH } from '@/app/api/receipts/[receiptId]/route';

const context = { params: Promise.resolve({ receiptId: 'r1' }) };

beforeEach(() => {
  userUpdates.length = 0;
  serviceUpdates.length = 0;
});

describe('PATCH /api/receipts/[receiptId]', () => {
  it('resets validation when the receipt file is replaced', async () => {
    const form = new FormData();
    form.append('merchant_name', 'New Shop');
    form.append('receipt_file', new File([new Uint8Array([1])], 'new.png', { type: 'image/png' }));

    const response = await PATCH(
      new NextRequest('https://app.example.com/api/receipts/r1', { method: 'PATCH', body: form }),
      context
    );

    expect(response.status).toBe(200);
    expect(userUpdates).toEqual([]);
    expect(serviceUpdates[0]).toMatchObject({
      merchant_name: 'New Shop',
      validation_status: 'pending',
      validation_reason: null,
      validated_at: null,
      ai_extracted_data: {},
    });
    expect(serviceUpdates[0].receipt_image_url).toMatch(/^user-1\/.+\.png$/);
  });

  it('edits details with the user session and leaves validation alone', async () => {
    const response = await PATCH(
      new NextRequest('https://app.example.com/api/receipts/r1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ merchant_name: 'Renamed' }),
      }),
      context
    );

    expect(response.status).toBe(200);
    expect(serviceUpdates).toEqual([]);
    expect(userUpdates).toEqual([{ merchant_name: 'Renamed' }]);
  });
});

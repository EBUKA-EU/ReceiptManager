// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const USER_ID = '11111111-2222-3333-4444-555555555555';
const calls: string[] = [];

const stripe = {
  subscriptions: {
    retrieve: vi.fn(),
    cancel: vi.fn(),
  },
};

const state = {
  stripeSubscriptionId: null as string | null,
  deleteUserError: null as { message: string } | null,
  files: {} as Record<string, string[]>,
};

const storage = {
  from: (bucket: string) => ({
    list: vi.fn(async (_path: string, { limit, offset }: { limit: number; offset: number }) => ({
      data: (state.files[bucket] ?? [])
        .slice(offset, offset + limit)
        .map((name) => ({ name, id: `id-${name}` })),
      error: null,
    })),
    remove: vi.fn(async (paths: string[]) => {
      calls.push(`remove:${bucket}:${paths.length}`);
      return { error: null };
    }),
  }),
};

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: async () => ({ data: { user: { id: USER_ID } } }),
      signOut: async () => ({ error: null }),
    },
  })),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { stripe_subscription_id: state.stripeSubscriptionId },
            error: null,
          }),
        }),
      }),
    }),
    auth: {
      admin: {
        deleteUser: vi.fn(async () => {
          calls.push('deleteUser');
          return { error: state.deleteUserError };
        }),
      },
    },
    storage,
  })),
}));

vi.mock('@/lib/stripe/server', () => ({ getStripeServerClient: () => stripe }));

import { DELETE } from '@/app/api/account/delete/route';
import {
  cancelSubscriptionForDeletedAccount,
  removeUserStorageFolders,
} from '@/lib/account/delete-account-data';
import { createReauthToken } from '@/lib/security/reauth';

function deleteRequest() {
  const request = new NextRequest('https://app.example.com/api/account/delete', {
    method: 'DELETE',
  });
  request.cookies.set('rm_recent_reauth_at', createReauthToken(USER_ID, 'service-key'));
  return request;
}

beforeEach(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  calls.length = 0;
  state.stripeSubscriptionId = null;
  state.deleteUserError = null;
  state.files = {};
  stripe.subscriptions.retrieve.mockReset().mockResolvedValue({ status: 'active' });
  stripe.subscriptions.cancel.mockReset().mockImplementation(async () => {
    calls.push('stripeCancel');
    return {};
  });
});

describe('DELETE /api/account/delete', () => {
  it('cancels the subscription, deletes the user, then removes their files', async () => {
    state.stripeSubscriptionId = 'sub_123';
    state.files = { 'receipts-private': ['a.png', 'b.pdf'], avatars: ['avatar.png'] };

    const response = await DELETE(deleteRequest());

    expect(response.status).toBe(200);
    expect(stripe.subscriptions.cancel).toHaveBeenCalledWith('sub_123');
    expect(calls).toEqual([
      'stripeCancel',
      'deleteUser',
      'remove:receipts-private:2',
      'remove:avatars:1',
    ]);
  });

  it('keeps the account when the subscription cannot be cancelled', async () => {
    state.stripeSubscriptionId = 'sub_123';
    stripe.subscriptions.cancel.mockRejectedValueOnce(new Error('stripe down'));

    const response = await DELETE(deleteRequest());

    expect(response.status).toBe(502);
    expect(calls).not.toContain('deleteUser');
  });

  it('keeps the files when the account itself cannot be deleted', async () => {
    state.deleteUserError = { message: 'Database error deleting user' };
    state.files = { 'receipts-private': ['a.png'] };

    const response = await DELETE(deleteRequest());

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('Database error');
    expect(calls).toEqual(['deleteUser']);
  });

  it('deletes a free account without calling Stripe', async () => {
    const response = await DELETE(deleteRequest());

    expect(response.status).toBe(200);
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });
});

describe('cancelSubscriptionForDeletedAccount', () => {
  it('skips subscriptions that have already ended', async () => {
    stripe.subscriptions.retrieve.mockResolvedValueOnce({ status: 'canceled' });

    await expect(cancelSubscriptionForDeletedAccount(stripe as never, 'sub_1')).resolves.toBe(
      'already_ended'
    );
    expect(stripe.subscriptions.cancel).not.toHaveBeenCalled();
  });

  it('treats a subscription Stripe no longer has as ended', async () => {
    stripe.subscriptions.retrieve.mockRejectedValueOnce({ code: 'resource_missing' });

    await expect(cancelSubscriptionForDeletedAccount(stripe as never, 'sub_1')).resolves.toBe(
      'already_ended'
    );
  });

  it('rethrows any other Stripe error', async () => {
    stripe.subscriptions.retrieve.mockRejectedValueOnce(new Error('rate limited'));

    await expect(cancelSubscriptionForDeletedAccount(stripe as never, 'sub_1')).rejects.toThrow(
      'rate limited'
    );
  });
});

describe('removeUserStorageFolders', () => {
  it('pages through large folders and removes in batches', async () => {
    state.files = {
      'receipts-private': Array.from({ length: 250 }, (_, i) => `${i}.png`),
    };

    const failed = await removeUserStorageFolders(storage as never, USER_ID);

    expect(failed).toEqual([]);
    expect(calls).toEqual([
      'remove:receipts-private:100',
      'remove:receipts-private:100',
      'remove:receipts-private:50',
    ]);
  });

  it('refuses an id that is not a uuid', async () => {
    await expect(removeUserStorageFolders(storage as never, '')).rejects.toThrow();
    await expect(removeUserStorageFolders(storage as never, '../other')).rejects.toThrow();
  });
});

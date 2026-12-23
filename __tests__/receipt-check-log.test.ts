// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({ insert: (row: unknown) => insert(table, row) }),
  }),
}));

import { describeCheckFailure, logReceiptCheck } from '@/lib/ai/receipt-check-log';

beforeEach(() => {
  insert.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('logReceiptCheck', () => {
  it('saves one row per check', async () => {
    insert.mockResolvedValue({ error: null });

    await logReceiptCheck({
      userId: 'user-1',
      kind: 'upload',
      outcome: 'invalid',
      reason: 'x'.repeat(1500),
      extractedData: { amount: 3 },
      fileType: 'image/png',
    });

    expect(insert).toHaveBeenCalledWith('receipt_checks', {
      user_id: 'user-1',
      receipt_id: null,
      kind: 'upload',
      outcome: 'invalid',
      reason: 'x'.repeat(1000),
      extracted_data: { amount: 3 },
      file_type: 'image/png',
    });
  });

  it('never stops an upload when the table is missing or the database fails', async () => {
    insert.mockResolvedValue({ error: { message: 'relation "receipt_checks" does not exist' } });
    await expect(
      logReceiptCheck({ userId: 'u', kind: 'upload', outcome: 'valid', fileType: 'image/png' })
    ).resolves.toBeUndefined();

    insert.mockRejectedValue(new Error('network'));
    await expect(
      logReceiptCheck({ userId: 'u', kind: 'upload', outcome: 'valid', fileType: 'image/png' })
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('describes failures briefly', () => {
    expect(describeCheckFailure(new TypeError('fetch failed'))).toBe('TypeError: fetch failed');
  });
});

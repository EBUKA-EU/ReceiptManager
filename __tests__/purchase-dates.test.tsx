import { render, screen } from '@testing-library/react';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import ReceiptModerationList from '@/components/admin/ReceiptModerationList';
import { parseReceiptText } from '@/lib/ocr/parse-receipt-text';

const originalTimeZone = process.env.TZ;

function scannedDate(date: string) {
  return parseReceiptText(`CORNER BAKERY LTD\nDate: ${date}\nTotal $12.99`).date;
}

// A purchase date is a calendar day, so it must not change with the time zone.
// Offsets are in minutes behind UTC on 5 March 2026.
describe.each([
  ['America/Halifax', 240],
  ['America/Vancouver', 480],
  ['UTC', 0],
  ['Asia/Tokyo', -540],
])('purchase dates in %s', (timeZone, offset) => {
  beforeEach(() => {
    process.env.TZ = timeZone;
    // Make sure the time zone really changed, or these tests prove nothing.
    expect(new Date(2026, 2, 5).getTimezoneOffset()).toBe(offset);
  });

  afterAll(() => {
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  it.each(['2026-03-05', '2026-3-5', '03/05/2026', 'Mar 5, 2026'])(
    'reads %s from a receipt as 5 March',
    (date) => {
      expect(scannedDate(date)).toBe('2026-03-05');
    }
  );

  it.each(['2026-13-05', '2026-02-30'])('ignores %s, which is not a real date', (date) => {
    expect(scannedDate(date)).toBeNull();
  });

  it('shows the stored day in the admin receipt list', () => {
    render(
      <ReceiptModerationList
        initialReceipts={[
          {
            id: 'r1',
            user_id: 'u1',
            owner_name: 'Alice',
            merchant_name: 'Corner Bakery',
            amount: 12.99,
            currency: 'CAD',
            category: 'Groceries',
            purchased_at: '2026-03-05T00:00:00+00:00',
            created_at: '2026-03-06T10:00:00+00:00',
            deleted_at: null,
            deleted_by: null,
            delete_reason: null,
          },
        ]}
      />
    );

    expect(screen.getByText(/Purchased Mar 5, 2026/)).toBeInTheDocument();
  });
});

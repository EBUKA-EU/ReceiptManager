import { describe, expect, it } from 'vitest';
import { buildReceiptsCsv, toCsvCell } from '@/lib/exports/receipts-csv';

describe('toCsvCell', () => {
  it('quotes values with commas, quotes or line breaks', () => {
    expect(toCsvCell('Smith, John')).toBe('"Smith, John"');
    expect(toCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(toCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('stops spreadsheet formulas from running', () => {
    expect(toCsvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(toCsvCell('+1')).toBe("'+1");
    expect(toCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('leaves numbers and empty values alone', () => {
    expect(toCsvCell(-4.5)).toBe('-4.5');
    expect(toCsvCell(null)).toBe('');
  });
});

describe('buildReceiptsCsv', () => {
  it('writes a header and one row per receipt', () => {
    const csv = buildReceiptsCsv([
      {
        purchased_at: '2026-03-12T12:00:00.000Z',
        merchant_name: 'Corner Bakery',
        category: 'Groceries',
        amount: 3.5,
        currency: 'USD',
        notes: null,
        validation_status: 'pending',
        created_at: '2026-03-13T09:00:00.000Z',
      },
    ]);

    expect(csv).toBe(
      '﻿Purchase date,Merchant,Category,Amount,Currency,Notes,Validation status,Added on\r\n' +
        '2026-03-12,Corner Bakery,Groceries,3.50,USD,,pending,2026-03-13\r\n'
    );
  });
});

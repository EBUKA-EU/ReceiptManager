// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findReceiptDate } from '@/lib/ocr/receipt-date';

const TODAY = '2026-12-30';
const read = (text: string, today = TODAY) => findReceiptDate(text, today);

describe('findReceiptDate', () => {
  it.each([
    '2026-12-18',
    '2026/12/18',
    '2026.12.18',
    '12/18/2026',
    '18/12/2026',
    '18-12-2026',
    '18.12.2026',
    '12/18/26',
    '18/12/26',
    '26/12/18',
    'Dec 18, 2026',
    'December 18th 2026',
    '18 Dec 2026',
    '18 December, 2026',
    '18-DEC-26',
    '18DEC2026',
  ])('reads %s as 18 December 2026', (printed) => {
    expect(read(`SHOP\n${printed} 10:42\nMilk 3.50`)).toEqual({
      date: '2026-12-18',
      isUncertain: false,
    });
  });

  it('reads the month first when both orders are possible, and says it is unsure', () => {
    expect(read('05/12/2026')).toEqual({ date: '2026-05-12', isUncertain: true });
  });

  it('uses the day first when the other order would be in the future', () => {
    expect(read('05/12/2026', '2026-05-20')).toEqual({ date: '2026-05-12', isUncertain: false });
    expect(read('12/05/2026', '2026-05-20')).toEqual({ date: '2026-05-12', isUncertain: false });
  });

  it('is sure when the day and month are the same', () => {
    expect(read('05/05/2026')).toEqual({ date: '2026-05-05', isUncertain: false });
  });

  it('skips future dates such as a return deadline', () => {
    expect(read('2026-12-18\nMilk 3.50\nReturn by 2027-01-17').date).toBe('2026-12-18');
  });

  it('prefers the date near the payment', () => {
    const items = 'Item one 1.00\nItem two 2.00\nItem three 3.00\n';
    expect(read(`Paid 2026-12-18\n${items}Printed 2026-12-20`).date).toBe('2026-12-18');
  });

  it.each([
    '2026-13-05',
    '2026-02-30',
    '31/31/2026',
    '1.10.25',
    '902-555-1234',
    '18 Dec 10:30',
    '12 Market 2024',
    'no date here',
  ])('finds no date in %s', (text) => {
    expect(read(text)).toEqual({ date: null, isUncertain: false });
  });
});

import { describe, expect, it } from 'vitest';
import { APP_CURRENCY, formatMoney } from '@/lib/currency';

describe('formatMoney', () => {
  it('shows Canadian dollars by default', () => {
    expect(APP_CURRENCY).toBe('CAD');
    expect(formatMoney(12.5)).toBe('$12.50');
    expect(formatMoney(12.5, null)).toBe('$12.50');
  });

  it('marks other currencies clearly', () => {
    expect(formatMoney(12.5, 'USD')).toBe('US$12.50');
  });
});

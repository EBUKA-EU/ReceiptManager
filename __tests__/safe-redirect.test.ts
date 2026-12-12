import { describe, expect, it } from 'vitest';
import { getSafeRedirectPath } from '@/lib/security/safe-redirect';

describe('getSafeRedirectPath', () => {
  it.each([
    ['/dashboard/receipts/abc', '/dashboard/receipts/abc'],
    ['/dashboard/receipts?page=2#top', '/dashboard/receipts?page=2#top'],
    ['/reset-password', '/reset-password'],
  ])('allows same-origin path %s', (input, expected) => {
    expect(getSafeRedirectPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [''],
    ['dashboard'],
    ['https://evil.com'],
    ['//evil.com'],
    ['//evil.com/dashboard'],
    ['/\\evil.com'],
    ['/\t/evil.com'],
    ['/\n/evil.com'],
    ['javascript:alert(1)'],
  ])('falls back for unsafe value %j', (input) => {
    expect(getSafeRedirectPath(input)).toBe('/dashboard');
  });

  it('uses the provided fallback', () => {
    expect(getSafeRedirectPath('//evil.com', '/')).toBe('/');
  });
});

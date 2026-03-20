import { describe, expect, it } from 'vitest';
import {
  sanitizeEmail,
  sanitizeProfileName,
  sanitizeStoredOptionalText,
  sanitizeStoredText,
} from '@/lib/security/sanitize';

describe('sanitize utilities', () => {
  // Verifies baseline whitespace cleanup for single-line text.
  it('normalizes whitespace and trims text', () => {
    expect(sanitizeStoredText('   Hello    world   ')).toBe('Hello world');
  });

  // Verifies that multi-line content keeps meaningful line separation.
  it('preserves line breaks when requested', () => {
    expect(
      sanitizeStoredText('  first   line\n\n\n second    line ', { preserveNewlines: true })
    ).toBe('first line\n\nsecond line');
  });

  // Verifies that angle brackets are neutralized before persistence.
  it('neutralizes angle brackets', () => {
    expect(sanitizeStoredText('<script>alert(1)</script>')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;'
    );
  });

  // Verifies optional fields become null instead of empty strings.
  it('returns null for empty optional values', () => {
    expect(sanitizeStoredOptionalText('   ')).toBeNull();
  });

  // Verifies canonical email normalization for lookups/comparisons.
  it('normalizes and lowercases emails', () => {
    expect(sanitizeEmail('  USER@Example.COM  ')).toBe('user@example.com');
  });

  // Verifies defensive length limiting for profile name storage.
  it('limits profile names to maximum length', () => {
    const longName = 'a'.repeat(150);
    expect(sanitizeProfileName(longName).length).toBe(100);
  });
});

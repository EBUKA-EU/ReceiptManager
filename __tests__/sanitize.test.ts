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

  // Text is stored as typed; React escapes it on display, so encoding it here
  // only made "<" appear as "&lt;".
  it('keeps angle brackets as typed', () => {
    expect(sanitizeStoredText('Fish & Chips <deluxe>')).toBe('Fish & Chips <deluxe>');
  });

  it('still strips control characters', () => {
    expect(sanitizeStoredText('Shop\u0000\u0007 Name')).toBe('Shop Name');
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

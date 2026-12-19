type SanitizeTextOptions = {
  maxLength?: number;
  preserveNewlines?: boolean;
  lowerCase?: boolean;
};

// Remove non-printable control characters that are not useful for stored text.
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function normalizeWhitespace(input: string, preserveNewlines: boolean) {
  // For single-line inputs, collapse all whitespace runs to a single space.
  if (!preserveNewlines) {
    return input.replace(/\s+/g, ' ').trim();
  }

  // For multi-line inputs, normalize each line and keep at most one blank line gap.
  return input
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Stored text is kept as the user typed it (including < and >). It is safe to
// display because React escapes text when it renders it, and the app never
// inserts stored text as raw HTML. HTML-encoding it here as well made "<"
// show up as "&lt;" on screen and in exports.

export function sanitizeStoredText(value: unknown, options: SanitizeTextOptions = {}) {
  // Non-string values are treated as empty input.
  if (typeof value !== 'string') {
    return '';
  }

  const { maxLength, preserveNewlines = false, lowerCase = false } = options;

  // Canonicalize unicode/newlines first, then strip control chars.
  let normalized = value.normalize('NFKC').replace(/\r\n?/g, '\n').replace(CONTROL_CHARS_REGEX, '');

  // Apply whitespace normalization.
  normalized = normalizeWhitespace(normalized, preserveNewlines);

  // Lowercase when the field requires case-insensitive canonical form (e.g., email).
  if (lowerCase) {
    normalized = normalized.toLowerCase();
  }

  // Enforce hard field-length limits before persistence.
  if (typeof maxLength === 'number' && maxLength > 0 && normalized.length > maxLength) {
    normalized = normalized.slice(0, maxLength);
  }

  return normalized;
}

export function sanitizeStoredOptionalText(value: unknown, options: SanitizeTextOptions = {}) {
  // Optional text fields are stored as null when empty after sanitization.
  const normalized = sanitizeStoredText(value, options);
  return normalized ? normalized : null;
}

export function sanitizeEmail(value: unknown) {
  // Email storage is normalized to lowercase and capped to RFC-safe length.
  return sanitizeStoredText(value, { lowerCase: true, maxLength: 254 });
}

export function sanitizeProfileName(value: unknown) {
  // Profile names use the shared text sanitizer with a tighter max length.
  return sanitizeStoredText(value, { maxLength: 100 });
}

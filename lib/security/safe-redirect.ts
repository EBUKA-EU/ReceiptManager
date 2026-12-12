// Validates user-supplied redirect targets (e.g. `?next=`) so they can only
// point at a path on this site, never at another origin.

const PLACEHOLDER_ORIGIN = 'http://same-origin.invalid';

/**
 * Returns `value` as a same-origin path (pathname + search + hash) if it is
 * one, otherwise `fallback`. Rejects protocol-relative URLs such as
 * `//evil.com` and `/\evil.com`, absolute URLs, and anything the URL parser
 * would resolve to a different origin (e.g. paths containing tabs/newlines).
 */
export function getSafeRedirectPath(
  value: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }

  try {
    const url = new URL(value, PLACEHOLDER_ORIGIN);
    if (url.origin !== PLACEHOLDER_ORIGIN) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

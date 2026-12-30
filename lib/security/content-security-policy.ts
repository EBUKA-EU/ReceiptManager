// Builds the Content-Security-Policy header: what the browser may load, run and
// contact. Used by next.config.ts, so it must not import with the "@/" alias.

/** Tesseract downloads its English language data from here for the receipt scan. */
const SCAN_LANGUAGE_DATA = 'https://cdn.jsdelivr.net';

function supabaseSources(supabaseUrl: string | undefined): string[] {
  try {
    const { host, protocol } = new URL(supabaseUrl ?? '');
    return [`${protocol}//${host}`, `${protocol === 'http:' ? 'ws' : 'wss'}://${host}`];
  } catch {
    // The app cannot start without this address; it reports that clearly itself.
    return [];
  }
}

export function buildContentSecurityPolicy(options: {
  isProduction: boolean;
  supabaseUrl: string | undefined;
}): string {
  const { isProduction, supabaseUrl } = options;

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    // Next.js puts small inline scripts in each page. Tesseract needs
    // WebAssembly. Only the development tools need eval.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isProduction ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    // Profile and team photos can be hosted anywhere.
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    ['connect-src', "'self'", ...supabaseSources(supabaseUrl), SCAN_LANGUAGE_DATA].join(' '),
    "worker-src 'self' blob:",
    ...(isProduction ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

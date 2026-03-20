# Security Headers and CSP

This project sets baseline security headers globally in Next.js via `next.config.ts`.

## Configured Headers

| Header | Value | Purpose |
| --- | --- | --- |
| `Content-Security-Policy` | Directive-based policy | Restricts where content can load from and reduces XSS/injection risk. |
| `X-Frame-Options` | `DENY` | Prevents clickjacking by blocking iframe embedding. |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME sniffing for script/style responses. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limits referrer data leakage while preserving analytics usefulness. |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Enforces HTTPS for supporting browsers. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Denies high-risk browser capabilities by default. |

## CSP Directives

The current CSP is:

- `default-src 'self'`
- `base-uri 'self'`
- `frame-ancestors 'none'`
- `object-src 'none'`
- `form-action 'self'`
- `script-src 'self' 'unsafe-inline' 'unsafe-eval'`
- `style-src 'self' 'unsafe-inline'`
- `img-src 'self' data: blob: https:`
- `font-src 'self' data:`
- `connect-src 'self' https: wss:`
- `upgrade-insecure-requests` (production only)

## Why Some CSP Directives Are Relaxed

- `script-src` includes `unsafe-inline` and `unsafe-eval` to avoid blocking core Next.js development/runtime behavior.
- `style-src` includes `unsafe-inline` because many UI libraries and runtime style systems rely on inline styles.
- `connect-src` allows `https:` and `wss:` for external APIs (including Supabase) and realtime/websocket traffic.

These should be tightened further over time after collecting CSP violation reports and validating all runtime dependencies.

## Validation Checklist

- Start app and browse core routes: landing, login, signup, dashboard, profile, admin/owner paths.
- Confirm there are no browser console CSP violations that break critical rendering or API requests.
- Verify response headers are present on HTML document responses.

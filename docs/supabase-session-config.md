# Supabase Session and JWT Configuration (Closes #36)

This document describes the session and JWT configuration for Receipt Manager and how it aligns with the application's authentication behavior.

## Overview

Session behavior has two layers:

| Layer | Where | Purpose |
|-------|-------|---------|
| **Supabase JWT & refresh** | Supabase Dashboard | Access token lifetime; refresh token rotation |
| **App inactivity timeout** | `lib/supabase/proxy.ts` | Two-tier session auto timeout: 15 min for sensitive routes, 1 h for others |

Both layers work together. Supabase manages token validity; the app adds a two-tier inactivity timeout: shorter for sensitive areas (dashboard, profile, admin), longer for homepage and other pages.

---

## 0. Review Current Supabase Authentication Session Settings

Before changing anything, review your current configuration:

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → your project.
2. Go to **Project Settings** → **API** → **JWT Settings**. Note the current **JWT expiry** value.
3. Go to **Authentication** → **Settings**. Check whether **Refresh token rotation** is enabled (default: yes).

Use this baseline to decide if adjustments are needed. The recommended values below balance security and usability.

---

## 1. Recommended Supabase Dashboard Settings

### JWT Expiration (Project Settings → API → JWT Settings)

| Setting | Recommended Value | Rationale |
|---------|-------------------|-----------|
| **JWT expiry** | `3600` (1 hour) | Balances security and UX. Shorter tokens reduce exposure if stolen; 1 hour avoids frequent refreshes during normal use. |

### Session / Refresh Behavior (Authentication → Settings)

Supabase uses refresh tokens to issue new JWTs when the access token expires. The `@supabase/ssr` client handles this automatically on each request that reads cookies.

| Behavior | Status |
|----------|--------|
| **Refresh token rotation** | Use Supabase defaults (enabled) |
| **Session persistence** | Cookie-based; `@supabase/ssr` manages Set-Cookie on refresh |

---

## 2. How to Configure

1. Open [Supabase Dashboard](https://supabase.com/dashboard) and select your project.
2. Go to **Project Settings** (gear icon) → **API**.
3. Under **JWT Settings**, set **JWT expiry** to `3600` (seconds).
4. Save changes.

---

## 3. App-Level Session Behavior

The app adds a two-tier session auto timeout based on the current route:

| Area | Routes | Timeout | Env var |
|------|--------|---------|---------|
| **Sensitive** | `/admin`, `/owner`, `/profile`, `/dashboard/profile`, `/dashboard/settings`, `/dashboard/subscription`, `/dashboard/critical-actions` | 15 min | `INACTIVITY_TIMEOUT_MINUTES` |
| **General** | All other protected pages (dashboard home, receipts, activity) | 1 hour | `INACTIVITY_TIMEOUT_GENERAL_MINUTES` |

- **Implementation:** `lib/supabase/proxy.ts` tracks the httpOnly `rm_last_activity_at` cookie; when exceeded it signs out this device only (`scope: 'local'`) and redirects to `/login?reason=inactive-timeout&next=<page>`.
- **API calls count as activity:** requests to `/api/*` refresh the cookie while it is still within the 15-minute window, so filling in a form or using the assistant keeps the session alive. They never revive a session that has already timed out.
- **Fresh logins start fresh:** an activity timestamp older than the user's latest sign-in is ignored.
- **Logout** goes through `POST /api/auth/logout`, which signs out and clears the httpOnly session cookies.
- This is independent of Supabase JWT expiry. A user can be signed out for inactivity even if their JWT is still valid.

---

## 4. Documented Configuration Decisions

| Decision | Value | Reason |
|----------|-------|--------|
| JWT expiry | 3600 s (1 h) | Reduces stolen-token impact; 1 h is typical for web apps |
| Inactivity timeout (sensitive) | 15 min | Shorter timeout for admin, owner and account pages; configurable |
| Inactivity timeout (general) | 60 min | Longer timeout for receipts and other dashboard pages; configurable |
| Refresh token rotation | Supabase default | Standard security practice |

---

## 5. Verification Checklist (Criterion 5)

- [ ] Log in and visit `/dashboard`.
- [ ] Stay active: session should persist across page loads.
- [ ] On `/dashboard/settings`: after 15+ min idle, redirect to login with "session timed out due to inactivity".
- [ ] On `/dashboard/receipts`: after 60+ min idle, redirect to login with same message.
- [ ] After logging back in, return to the page that timed out.
- [ ] After 1+ hour: Supabase refresh should issue new JWT; no unexpected sign-out if active.
- [ ] "Remember me" unchecked: session ends when browser closes.

---

## Related Documentation

- [docs/supabase-setup.md](supabase-setup.md) — Initial Supabase setup
- `lib/supabase/proxy.ts` — Session refresh and inactivity logic
- `app/(auth)/login/page.tsx` — Handles `reason=inactive-timeout` and `reason=session-ended`

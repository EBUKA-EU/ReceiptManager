# Supabase Setup (Receipt Manager)

This project is pre-wired to Supabase for:

- Authentication (email + password)
- Session handling in `proxy.ts`
- Initial database schema (`profiles`, `receipts`) with RLS

## 1. Create a Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. Click **New project**
3. Choose your organization
4. Set:
   - Project name: `receipt-manager`
   - Database password: generate and save securely
   - Region: closest to your users
5. Wait until the project is ready

## 2. Configure Authentication

In Supabase Dashboard:

1. Open **Authentication -> URL Configuration**
2. Set **Site URL** to:
   - `http://localhost:3000` (local dev)
3. Add **Redirect URLs**:
   - `http://localhost:3000/auth/callback`

## 2b. Configure Session and JWT Lifetime (Issue #36)

For JWT expiry, session refresh behavior, and app inactivity timeouts, follow:

- **[docs/supabase-session-config.md](supabase-session-config.md)** — Review current settings, set JWT expiry to 3600, document decisions, and verify auth.

## 3. Add Environment Variables

From **Project Settings -> API**, copy values into `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
RESEND_API_KEY=...
INVITE_FROM_EMAIL=onboarding@yourdomain.com
```

Notes:

- `NEXT_PUBLIC_` variables are safe for the browser.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it in client code.
- `RESEND_API_KEY` and `INVITE_FROM_EMAIL` are required for owner-sent admin invites that include temporary passwords.

## 4. Apply Initial Database Schema

1. Open **SQL Editor** in Supabase
2. Run the SQL from:
   - `supabase/migrations/20260302_init_receipt_manager.sql`
   - `supabase/migrations/20260304_receipt_storage.sql`

This creates:

- `public.profiles`
- `public.receipts`
- RLS policies to isolate each user's data
- Trigger to auto-create `profiles` row when a user signs up
- Private storage bucket: `receipts-private`
- Storage RLS policies so each user can access only their own files

## 5. Start the App

```bash
pnpm install
pnpm dev
```

Then verify:

1. Go to `/signup` and create an account
2. Confirm email if verification is enabled
3. Log in via `/login`
4. Visit `/dashboard` and `/profile` (protected routes)

## Files Added/Updated for Supabase

- `lib/supabase/client.ts` - browser client
- `lib/supabase/server.ts` - server client
- `lib/supabase/proxy.ts` - session refresh + route guard logic
- `app/auth/callback/route.ts` - auth callback exchange route
- `proxy.ts` - wired to Supabase session handling
- `app/(auth)/login/page.tsx` - real sign-in flow
- `app/(auth)/signup/page.tsx` - real sign-up flow
- `supabase/migrations/20260302_init_receipt_manager.sql` - initial schema
- `supabase/migrations/20260304_receipt_storage.sql` - private storage bucket + RLS policies

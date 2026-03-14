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

## 2c. Enable Custom Access Token Hook for RBAC (`user_role`)

This project’s RLS / RBAC logic (e.g., `authorize()` checks for admin/owner) relies on a custom JWT claim `user_role` that is populated via Supabase’s **Custom access token hook**. If this hook is not enabled, admin/owner policies may fail silently because the expected claim is missing.

In Supabase Dashboard:

1. Go to **Authentication -> Hooks -> Custom access token**
2. Enable the **Custom access token hook**
3. Set the **Endpoint URL** to the service used by this project to generate custom access tokens (for example, a Supabase Edge Function or another API that adds the `user_role` claim)
4. Save the configuration

After enabling the hook, sign out and sign back in to ensure new JWTs include the `user_role` claim so RLS policies can correctly grant admin/owner access.

## 3. Add Environment Variables

From **Project Settings -> API**, copy values into `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

Notes:

- `NEXT_PUBLIC_` variables are safe for the browser.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it in client code.
- Auth verification and password emails are handled by Supabase Auth email settings, and RBAC / admin routes rely on the custom access token hook + `user_role` claim configured in section **2c**.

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

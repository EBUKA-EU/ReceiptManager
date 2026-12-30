# Supabase Setup (Receipt Manager)

This project is pre-wired to Supabase for:

- Authentication (email + password)
- Session handling in `proxy.ts`
- Database schema, roles, billing and storage, protected by row level security (RLS)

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
```

Notes:

- `NEXT_PUBLIC_` variables are safe for the browser.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it in client code.
- Auth verification and password emails are handled by Supabase Auth email settings, and RBAC / admin routes rely on the custom access token hook + `user_role` claim configured in section **5**.

## 4. Create the Database

The SQL files in [supabase/migrations](../supabase/migrations) build the whole database. Each one relies on the files before it, so run **all of them, in filename order**. Use one of these ways, not both:

**SQL Editor:** open **SQL Editor** in Supabase, then paste and run each file, one at a time, from the first to the last.

**Supabase CLI (version 3):** from the project folder. The project ref is in your Supabase project's URL:

```bash
npx supabase@3 login
npx supabase@3 link your-project-ref
npx supabase@3 db push --remote
```

Keep `--remote`: without it, version 3 looks for a database on your own computer.

When adding a migration, name it `YYYYMMDDHHMMSS_what_it_does.sql` with a number that is unique and higher than every existing one. Do not rename or edit files that have already been run.

## 5. Enable the Access Token Hook (Admin and Owner Roles)

The database rules for admins and owners read a `user_role` claim from the user's token. The migrations create the function that adds it, `public.custom_access_token_hook`, but Supabase only calls it once you switch it on:

1. Go to **Authentication -> Hooks**
2. Add a **Customize Access Token (JWT) Claims** hook
3. Choose **Postgres** as the type, schema `public`, function `custom_access_token_hook`
4. Save, then sign out and back in so your token includes the claim

Without this hook, admin and owner pages open but the database hides other users' data from them.

## 6. Start the App

```bash
pnpm install
pnpm dev
```

Then verify:

1. Go to `/signup` and create an account
2. Confirm email if verification is enabled
3. Log in via `/login`
4. Visit `/dashboard` and `/profile` (protected routes)

### Make Yourself the Owner

New accounts are normal users. To open the admin and owner pages, run this in **SQL Editor** with your own email, then sign out and back in:

```sql
with me as (
  select id from auth.users where email = 'you@example.com'
), granted as (
  insert into public.user_roles (user_id, role)
  select id, 'owner' from me
  on conflict (user_id, role) do nothing
)
update public.profiles set role = 'owner' where id in (select id from me);
```

## Files Added/Updated for Supabase

- `lib/supabase/client.ts` - browser client
- `lib/supabase/server.ts` - server client
- `lib/supabase/proxy.ts` - session refresh + route guard logic
- `app/auth/callback/route.ts` - auth callback exchange route
- `proxy.ts` - wired to Supabase session handling
- `app/(auth)/login/page.tsx` - real sign-in flow
- `app/(auth)/signup/page.tsx` - real sign-up flow
- `supabase/migrations/` - database tables, access rules, functions and storage buckets

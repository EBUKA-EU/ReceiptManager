-- ============================================================================
-- Phase 2: Rewrite RLS policies to use authorize() with admin/owner access.
-- Existing self-access policies are kept intact.
-- Admin policies enforce non-admin target restrictions on profiles.
-- ============================================================================

-- ── PROFILES ────────────────────────────────────────────────────────────────

-- Admin/owner can read non-admin profiles
drop policy if exists "Admins can read non-admin profiles" on public.profiles;
create policy "Admins can read non-admin profiles"
  on public.profiles
  for select
  to authenticated
  using (
    (select public.authorize('profiles.read.non_admin'))
    and role not in ('admin', 'owner')
  );

-- Owner can read ALL profiles (including other admins)
drop policy if exists "Owners can read all profiles" on public.profiles;
create policy "Owners can read all profiles"
  on public.profiles
  for select
  to authenticated
  using (
    (auth.jwt() ->> 'user_role') = 'owner'
  );

-- Admin can update non-admin profiles only
drop policy if exists "Admins can update non-admin profiles" on public.profiles;
create policy "Admins can update non-admin profiles"
  on public.profiles
  for update
  to authenticated
  using (
    (select public.authorize('profiles.update.non_admin'))
    and role not in ('admin', 'owner')
  )
  with check (
    (select public.authorize('profiles.update.non_admin'))
    and role not in ('admin', 'owner')
  );

-- Owner can update all profiles
drop policy if exists "Owners can update all profiles" on public.profiles;
create policy "Owners can update all profiles"
  on public.profiles
  for update
  to authenticated
  using (
    (auth.jwt() ->> 'user_role') = 'owner'
  )
  with check (
    (auth.jwt() ->> 'user_role') = 'owner'
  );

-- ── RECEIPTS ────────────────────────────────────────────────────────────────

-- Admin/owner can read all receipts
drop policy if exists "Admins can read all receipts" on public.receipts;
create policy "Admins can read all receipts"
  on public.receipts
  for select
  to authenticated
  using (
    (select public.authorize('receipts.read.all'))
  );

-- Admin/owner can update all receipts
drop policy if exists "Admins can update all receipts" on public.receipts;
create policy "Admins can update all receipts"
  on public.receipts
  for update
  to authenticated
  using (
    (select public.authorize('receipts.update.all'))
  )
  with check (
    (select public.authorize('receipts.update.all'))
  );

-- Admin/owner can delete all receipts (soft-delete enforcement at app layer)
drop policy if exists "Admins can delete all receipts" on public.receipts;
create policy "Admins can delete all receipts"
  on public.receipts
  for delete
  to authenticated
  using (
    (select public.authorize('receipts.delete.all'))
  );

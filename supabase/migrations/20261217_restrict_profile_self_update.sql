-- Stop users from changing their own role or billing fields.
--
-- The "Users can update own profile" policy limits WHICH ROW a user can update,
-- but not WHICH COLUMNS. profiles.role was added after that policy was written,
-- so any signed-in user could set their own role to 'owner' through the
-- Supabase API. plan_type and the billing mirror columns had the same gap.
--
-- RLS cannot restrict columns, so this uses column-level privileges instead.
-- The existing RLS policies stay in place and still decide which rows apply.
--
-- Not affected: the service role key (role changes), and the SECURITY DEFINER
-- triggers that create profiles and sync role and billing fields.

begin;

-- Remove the table-wide privileges that covered every column.
-- Profiles are created by the handle_new_user() trigger, so clients never need
-- INSERT; leaving it would allow inserting a profile with an elevated role.
revoke insert, update on table public.profiles from anon, authenticated;

-- Allow only the fields the app edits with a user's own session.
-- Columns added to this table later are NOT updatable until listed here.
grant update (full_name, avatar_url, updated_at)
  on table public.profiles
  to authenticated;

commit;

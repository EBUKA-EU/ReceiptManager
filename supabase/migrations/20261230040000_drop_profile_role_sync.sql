-- Stop sign-in metadata changes from resetting a user's role.
--
-- 20260304010000_add_profile_role_mirror.sql copies the role in
-- auth.users.raw_app_meta_data to profiles.role whenever that metadata changes.
-- Roles have been kept in public.user_roles since
-- 20260313010000_rbac_foundation.sql, and the app never writes them to the
-- metadata. So any metadata change, such as linking another sign-in method, set
-- profiles.role back to 'user' and locked admins and owners out of their pages.
--
-- The live database does not have this trigger. Removing it here makes a
-- database built from these files behave the same. No roles are changed.

begin;

drop trigger if exists on_auth_user_role_updated on auth.users;
drop function if exists public.sync_profile_role_from_auth();

commit;

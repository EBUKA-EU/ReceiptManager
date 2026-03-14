-- Cleanup migration for environments that already applied the old
-- admin invitation mail flow migrations.

-- Remove signup hook/trigger for invitation token matching.
drop trigger if exists on_signup_check_admin_invitation on auth.users;
drop function if exists public.handle_admin_invitation_on_signup();

-- Remove email normalization trigger/function if previously created.
drop trigger if exists set_admin_invitation_email_lower on public.admin_invitations;
drop function if exists public.normalize_admin_invitation_email();

-- Remove RLS policies if table still exists.
drop policy if exists "Anyone can look up pending invitation by token" on public.admin_invitations;
drop policy if exists "Owners can read invitations" on public.admin_invitations;

-- Drop invitation table and related indexes.
drop table if exists public.admin_invitations;
drop index if exists public.idx_admin_invitations_token;
drop index if exists public.idx_admin_invitations_email;
drop index if exists public.idx_admin_invitations_email_lower;

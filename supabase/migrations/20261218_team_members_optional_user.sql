-- Let owners add team members who do not have an account.
--
-- The owner's "Add Team Member" form only collects the public details shown on
-- the About page (name, title, bio, photo) and never sends a user id, but
-- team_members.user_id was NOT NULL, so every add failed with a database
-- error. Owners are still linked to their account by the
-- handle_owner_team_member trigger; the UNIQUE constraint still stops one
-- account appearing twice, and allows any number of rows without an account.

alter table public.team_members
  alter column user_id drop not null;

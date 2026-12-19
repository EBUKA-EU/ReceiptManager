-- Let accounts be deleted when they appear in the audit log.
--
-- audit_logs.actor_user_id is NOT NULL but its foreign key says
-- ON DELETE SET NULL. Deleting a user who has ever acted (uploaded past the
-- limit, deleted a receipt as an admin, and so on) therefore failed with a
-- not-null violation, and the account could not be deleted.
--
-- Allowing NULL keeps the log entry when its actor is deleted. actor_name and
-- actor_role still record who it was.

alter table public.audit_logs
  alter column actor_user_id drop not null;

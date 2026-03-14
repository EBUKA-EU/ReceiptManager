-- Add actor_name and target_name columns to audit_logs for human-readable display.
alter table public.audit_logs add column if not exists actor_name text not null default '';
alter table public.audit_logs add column if not exists target_name text not null default '';

-- Make reason mandatory (backfill existing NULLs first).
update public.audit_logs set reason = '' where reason is null;
alter table public.audit_logs alter column reason set not null;
alter table public.audit_logs alter column reason set default '';

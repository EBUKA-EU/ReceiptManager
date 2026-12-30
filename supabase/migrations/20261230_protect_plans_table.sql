-- Protect the plans table (prices and monthly receipt limits).
--
-- The migration that creates public.plans never enabled row level security, so
-- on a database built from these files, anyone with the public API key could
-- have changed plan prices or limits. The live database already has it enabled;
-- this makes the migrations match and also removes the write privileges.
--
-- No policy is needed: the app only reads plans with the service role key and
-- through SECURITY DEFINER functions, and neither is affected by this.
--
-- Safe to run more than once, and at any time.

begin;

alter table public.plans enable row level security;

revoke insert, update, delete, truncate on table public.plans from public, anon, authenticated;

commit;

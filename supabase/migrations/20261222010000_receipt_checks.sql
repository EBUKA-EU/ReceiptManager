-- Log of AI receipt checks: one row per check, whether the file was accepted,
-- rejected or could not be checked. Rejected files are never stored, so this
-- is the only record of why they were refused.
--
-- Rows hold the AI's reason and what it read (shop, amount, date), which is
-- personal data. They are deleted after 90 days, and with the user's account.
-- Only the server writes rows; admins and owners can read them. Until this
-- migration is run, the app keeps working and just logs a warning.

begin;

create table if not exists public.receipt_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  receipt_id uuid references public.receipts (id) on delete set null,
  kind text not null check (kind in ('upload', 'replacement')),
  outcome text not null check (outcome in ('valid', 'invalid', 'unavailable', 'error')),
  reason text,
  extracted_data jsonb not null default '{}'::jsonb,
  file_type text,
  created_at timestamptz not null default now()
);

comment on table public.receipt_checks is
  'AI receipt check results, kept for 90 days. Written by the server only.';

create index if not exists idx_receipt_checks_created_at on public.receipt_checks (created_at);
create index if not exists idx_receipt_checks_user_id on public.receipt_checks (user_id);
create index if not exists idx_receipt_checks_receipt_id on public.receipt_checks (receipt_id);

alter table public.receipt_checks enable row level security;
revoke all on table public.receipt_checks from public, anon, authenticated;
grant select on table public.receipt_checks to authenticated;
grant select, insert, delete on table public.receipt_checks to service_role;

drop policy if exists "Admins can read receipt checks" on public.receipt_checks;
create policy "Admins can read receipt checks"
  on public.receipt_checks
  for select
  to authenticated
  using ((select public.authorize('admin.dashboard.read')));

-- Remove rows older than 90 days whenever new ones are added.
create or replace function public.prune_receipt_checks()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.receipt_checks where created_at < now() - interval '90 days';
  return null;
end;
$$;

revoke all on function public.prune_receipt_checks() from public, anon, authenticated;

drop trigger if exists prune_receipt_checks_after_insert on public.receipt_checks;
create trigger prune_receipt_checks_after_insert
  after insert on public.receipt_checks
  for each statement
  execute procedure public.prune_receipt_checks();

commit;

-- Keep counting an upload after its receipt is deleted.
--
-- The monthly limit and the waiting time between uploads were both worked out
-- from the rows in public.receipts. Users can delete their own receipts, which
-- gave the upload back and ended the wait, so uploading and deleting in a loop
-- got around the Free limit and could run up paid AI checks without end.
--
-- This records each upload in its own table when the receipt is saved. Users
-- can read their own rows but nobody can change them through the API, and
-- deleting a receipt leaves the row in place. It holds no receipt details and
-- is removed with the user's account.
--
-- Receipts that exist now are copied in, so current usage stays the same.
-- Receipts deleted before this runs are not known and stay uncounted. No
-- receipts are changed, and it is safe to run more than once.
--
-- Run this before deploying the app version that reads public.receipt_uploads.

begin;

create table if not exists public.receipt_uploads (
  -- Not a foreign key: the row must outlive the receipt.
  receipt_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null
);

comment on table public.receipt_uploads is
  'One row per receipt ever uploaded, kept after the receipt is deleted. Used for upload limits. Written by a trigger only.';

create index if not exists idx_receipt_uploads_user_created
  on public.receipt_uploads (user_id, created_at desc);

alter table public.receipt_uploads enable row level security;
revoke all on table public.receipt_uploads from public, anon, authenticated, service_role;
grant select on table public.receipt_uploads to authenticated, service_role;

drop policy if exists "Users can read own uploads" on public.receipt_uploads;
create policy "Users can read own uploads"
  on public.receipt_uploads
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.record_receipt_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.receipt_uploads (receipt_id, user_id, created_at)
  values (new.id, new.user_id, new.created_at)
  on conflict (receipt_id) do nothing;
  return null;
end;
$$;

revoke all on function public.record_receipt_upload() from public, anon, authenticated;

drop trigger if exists record_receipt_upload_after_insert on public.receipts;
create trigger record_receipt_upload_after_insert
  after insert on public.receipts
  for each row
  execute function public.record_receipt_upload();

-- The trigger above blocks new receipts until this commits, so none are missed.
insert into public.receipt_uploads (receipt_id, user_id, created_at)
select id, user_id, created_at
from public.receipts
on conflict (receipt_id) do nothing;

-- Same function as in 20261230020000_restore_receipt_limit_function.sql, except
-- that it counts public.receipt_uploads instead of public.receipts.
create or replace function public.enforce_receipt_monthly_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  subscription_plan_type text;
  subscription_status text;
  subscription_period_start timestamptz;
  subscription_period_end timestamptz;
  resolved_plan_type text;
  resolved_limit integer;
  current_month_receipt_count integer;
  free_plan_limit integer;
  usage_window_start timestamptz;
  usage_window_end timestamptz;
begin
  -- Serialize receipt inserts per user to avoid concurrent count-check bypasses.
  perform pg_advisory_xact_lock(hashtext(new.user_id::text)::bigint);

  -- Resolve latest subscription state for the user.
  select s.plan_type, s.status, s.current_period_start, s.current_period_end
  into subscription_plan_type, subscription_status, subscription_period_start, subscription_period_end
  from public.subscriptions s
  where s.user_id = new.user_id
  order by s.updated_at desc
  limit 1;

  -- Only active/trialing paid plans retain paid entitlements.
  if subscription_plan_type in ('pro', 'enterprise')
     and subscription_status in ('active', 'trialing') then
    resolved_plan_type := subscription_plan_type;
  else
    resolved_plan_type := 'free';
  end if;

  -- Determine usage window based on resolved plan:
  -- - Free plan: calendar month window in UTC.
  -- - Paid plans: subscription billing period.
  if resolved_plan_type = 'free' then
    usage_window_start := date_trunc('month', timezone('utc', now())) at time zone 'utc';
    usage_window_end := usage_window_start + interval '1 month';
  else
    usage_window_start := coalesce(
      subscription_period_start,
      date_trunc('month', timezone('utc', now())) at time zone 'utc'
    );
    usage_window_end := subscription_period_end;
  end if;

  -- Resolve monthly limit from plans table (null means unlimited).
  select p.monthly_receipt_limit
  into resolved_limit
  from public.plans p
  where p.plan_type = resolved_plan_type
  limit 1;

  if resolved_plan_type = 'free' and resolved_limit is null then
    -- Defensive fallback if plans row is missing/misconfigured.
    select p.monthly_receipt_limit
    into free_plan_limit
    from public.plans p
    where p.plan_type = 'free'
    limit 1;

    resolved_limit := coalesce(free_plan_limit, 22);
  end if;

  if resolved_limit is null then
    return new;
  end if;

  select count(*)::int
  into current_month_receipt_count
  from public.receipt_uploads u
  where u.user_id = new.user_id
    and u.created_at >= usage_window_start
    and (usage_window_end is null or u.created_at < usage_window_end);

  if current_month_receipt_count >= resolved_limit then
    raise exception 'RECEIPT_LIMIT_REACHED'
      using
        errcode = 'P0001',
        detail = format(
          'Monthly receipt limit reached for plan %s: %s receipts allowed.',
          resolved_plan_type,
          resolved_limit
        ),
        hint = 'Upgrade plan to increase or remove monthly receipt limits.';
  end if;

  return new;
end;
$$;

commit;

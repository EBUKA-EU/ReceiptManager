-- Enforce monthly receipt limits atomically at the database layer.
-- This prevents race-condition bypasses when concurrent inserts happen.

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
  from public.receipts r
  where r.user_id = new.user_id
    and r.created_at >= usage_window_start
    and (usage_window_end is null or r.created_at < usage_window_end);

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

drop trigger if exists enforce_receipt_monthly_limit_before_insert on public.receipts;
create trigger enforce_receipt_monthly_limit_before_insert
  before insert on public.receipts
  for each row
  execute procedure public.enforce_receipt_monthly_limit();

-- Support efficient per-user, per-window receipt counts used by the enforcement trigger.
create index if not exists idx_receipts_user_id_created_at
  on public.receipts (user_id, created_at);

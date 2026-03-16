-- ============================================================================
-- Billing foundation: plans + subscriptions + profile plan mirror
-- ============================================================================

create extension if not exists pgcrypto;

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  plan_type text not null unique check (plan_type in ('free', 'pro', 'enterprise')),
  plan_amount numeric(10, 2) not null check (plan_amount >= 0),
  monthly_receipt_limit integer check (monthly_receipt_limit is null or monthly_receipt_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.plans is 'Catalog of available billing plans and base prices.';

insert into public.plans (plan_type, plan_amount, monthly_receipt_limit)
values
  ('free', 0, 22),
  ('pro', 19.00, null),
  ('enterprise', 49.00, null)
on conflict (plan_type) do nothing;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_uuid uuid not null references public.plans(id),
  plan_type text not null check (plan_type in ('free', 'pro', 'enterprise')),
  plan_amount numeric(10, 2) not null check (plan_amount >= 0),
  status text not null check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

comment on table public.subscriptions is 'User subscription state. plan_uuid links to plans; plan_type/plan_amount are snapshot fields.';

create index if not exists idx_subscriptions_user_id on public.subscriptions(user_id);
create index if not exists idx_subscriptions_plan_type on public.subscriptions(plan_type);

alter table public.subscriptions enable row level security;

drop policy if exists "Users can read own subscription" on public.subscriptions;
create policy "Users can read own subscription"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Service role bypasses RLS in Supabase. This policy allows authenticated admin/owner reads.
drop policy if exists "Admins can read all subscriptions" on public.subscriptions;
create policy "Admins can read all subscriptions"
  on public.subscriptions
  for select
  to authenticated
  using ((select public.authorize('admin.dashboard.read')));

alter table public.profiles
  add column if not exists plan_type text not null default 'free'
  check (plan_type in ('free', 'pro', 'enterprise'));

create or replace function public.sync_subscription_snapshot_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row public.plans%rowtype;
begin
  select *
  into plan_row
  from public.plans
  where id = new.plan_uuid;

  if not found then
    raise exception 'Invalid plan_uuid in subscriptions: %', new.plan_uuid;
  end if;

  new.plan_type = plan_row.plan_type;
  new.plan_amount = plan_row.plan_amount;
  new.updated_at = now();

  return new;
end;
$$;

drop trigger if exists set_subscription_plan_snapshot on public.subscriptions;
create trigger set_subscription_plan_snapshot
  before insert or update on public.subscriptions
  for each row
  execute procedure public.sync_subscription_snapshot_fields();

create or replace function public.handle_new_user_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  free_plan_id uuid;
begin
  select id into free_plan_id
  from public.plans
  where plan_type = 'free'
  limit 1;

  if free_plan_id is null then
    raise exception 'Free plan not found in public.plans';
  end if;

  insert into public.subscriptions (
    user_id,
    plan_uuid,
    plan_type,
    plan_amount,
    status,
    current_period_start,
    current_period_end
  )
  values (
    new.id,
    free_plan_id,
    'free',
    0,
    'active',
    date_trunc('month', now() at time zone 'utc') at time zone 'utc',
    date_trunc('month', now() at time zone 'utc') at time zone 'utc' + interval '1 month'
  )
  on conflict (user_id) do nothing;

  update public.profiles
  set plan_type = 'free'
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_assign_subscription on auth.users;
create trigger on_auth_user_created_assign_subscription
  after insert on auth.users
  for each row
  execute procedure public.handle_new_user_subscription();

create or replace function public.sync_profile_plan_type_from_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set plan_type = new.plan_type
  where id = new.user_id;

  return new;
end;
$$;

drop trigger if exists sync_profile_plan_type_from_subscription_trigger on public.subscriptions;
create trigger sync_profile_plan_type_from_subscription_trigger
  after insert or update on public.subscriptions
  for each row
  execute procedure public.sync_profile_plan_type_from_subscription();

-- Backfill subscriptions for existing users missing a row.
insert into public.subscriptions (
  user_id,
  plan_uuid,
  plan_type,
  plan_amount,
  status,
  current_period_start,
  current_period_end
)
select
  u.id,
  p.id,
  p.plan_type,
  p.plan_amount,
  'active',
  date_trunc('month', now() at time zone 'utc') at time zone 'utc',
  date_trunc('month', now() at time zone 'utc') at time zone 'utc' + interval '1 month'
from auth.users u
join public.plans p on p.plan_type = 'free'
where not exists (
  select 1
  from public.subscriptions s
  where s.user_id = u.id
);

-- Backfill profile mirror from subscriptions.
update public.profiles pr
set plan_type = s.plan_type
from public.subscriptions s
where s.user_id = pr.id;

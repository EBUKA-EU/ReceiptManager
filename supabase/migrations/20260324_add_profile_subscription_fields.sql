-- Extend user profile data with subscription mirror fields for freemium gating.

alter table public.profiles
  add column if not exists billing_state text not null default 'free'
    check (billing_state in ('free', 'pro', 'enterprise', 'cancelled')),
  add column if not exists subscription_status text not null default 'active'
    check (subscription_status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  add column if not exists subscription_current_period_start timestamptz,
  add column if not exists subscription_current_period_end timestamptz;

create or replace function public.sync_profile_subscription_fields_from_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set
    plan_type = new.plan_type,
    billing_state = case
      when new.status = 'canceled' then 'cancelled'
      else new.plan_type
    end,
    subscription_status = new.status,
    subscription_current_period_start = new.current_period_start,
    subscription_current_period_end = new.current_period_end
  where id = new.user_id;

  return new;
end;
$$;

drop trigger if exists sync_profile_plan_type_from_subscription_trigger on public.subscriptions;
create trigger sync_profile_plan_type_from_subscription_trigger
  after insert or update on public.subscriptions
  for each row
  execute procedure public.sync_profile_subscription_fields_from_subscription();

update public.profiles pr
set
  plan_type = s.plan_type,
  billing_state = case
    when s.status = 'canceled' then 'cancelled'
    else s.plan_type
  end,
  subscription_status = s.status,
  subscription_current_period_start = s.current_period_start,
  subscription_current_period_end = s.current_period_end
from public.subscriptions s
where s.user_id = pr.id;

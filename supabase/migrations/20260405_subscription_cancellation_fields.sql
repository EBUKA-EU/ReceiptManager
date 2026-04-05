-- Add Stripe linkage and cancellation scheduling fields for subscriptions.

alter table public.subscriptions
  add column if not exists stripe_subscription_id text unique,
  add column if not exists stripe_customer_id text,
  add column if not exists cancel_at_period_end boolean not null default false;

alter table public.profiles
  add column if not exists subscription_cancel_at_period_end boolean not null default false;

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
      when new.cancel_at_period_end or new.status = 'canceled' then 'cancelled'
      else new.plan_type
    end,
    subscription_status = new.status,
    subscription_current_period_start = new.current_period_start,
    subscription_current_period_end = new.current_period_end,
    subscription_cancel_at_period_end = new.cancel_at_period_end
  where id = new.user_id;

  return new;
end;
$$;

update public.profiles pr
set
  plan_type = s.plan_type,
  billing_state = case
    when s.cancel_at_period_end or s.status = 'canceled' then 'cancelled'
    else s.plan_type
  end,
  subscription_status = s.status,
  subscription_current_period_start = s.current_period_start,
  subscription_current_period_end = s.current_period_end,
  subscription_cancel_at_period_end = s.cancel_at_period_end
from public.subscriptions s
where s.user_id = pr.id;

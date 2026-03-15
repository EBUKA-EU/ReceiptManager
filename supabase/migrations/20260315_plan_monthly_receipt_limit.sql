-- Add per-plan monthly receipt limits so entitlements can be data-driven.

alter table public.plans
  add column if not exists monthly_receipt_limit integer
  check (monthly_receipt_limit is null or monthly_receipt_limit >= 0);

update public.plans
set monthly_receipt_limit = case
  when plan_type = 'free' then 22
  when plan_type in ('pro', 'enterprise') then null
  else monthly_receipt_limit
end;

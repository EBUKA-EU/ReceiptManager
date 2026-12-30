-- Remove the receipt-limit trigger that blocks free users permanently.
--
-- Two BEFORE INSERT triggers enforce the receipt limit:
--   - enforce_receipt_monthly_limit_before_insert (kept): free users are
--     counted per calendar month (UTC), paid users per billing period. This
--     matches the app's own check in lib/billing/entitlements.ts.
--   - enforce_receipt_billing_period_window_limit (removed): counts every
--     user, free ones included, inside subscriptions.current_period_start and
--     current_period_end. Free users' rows are created with their signup month
--     as that window and are never moved on, so this trigger only ever counts
--     the signup month. A free user who uploaded 22 receipts in that month
--     could never upload again, in any later month.
--
-- The kept trigger is re-created here so the limit is still enforced even if
-- it had been dropped at some point.

begin;

drop trigger if exists enforce_receipt_billing_period_window_limit on public.receipts;
drop function if exists public.enforce_receipt_billing_period_window_limit();

drop trigger if exists enforce_receipt_monthly_limit_before_insert on public.receipts;
create trigger enforce_receipt_monthly_limit_before_insert
  before insert on public.receipts
  for each row
  execute function public.enforce_receipt_monthly_limit();

commit;

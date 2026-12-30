-- NOTE: This migration is intentionally a no-op.
-- The `public.plans.monthly_receipt_limit` column is created and seeded in
-- `20260315010000_subscriptions_and_plans.sql`. Keeping this file as a no-op avoids
-- running `ALTER TABLE public.plans` before the `plans` table exists on a
-- fresh database while preserving migration history integrity.

-- Previously, this file attempted to:
--   - add `monthly_receipt_limit` to `public.plans`
--   - seed per-plan limits
-- That logic now lives in `20260315010000_subscriptions_and_plans.sql`.

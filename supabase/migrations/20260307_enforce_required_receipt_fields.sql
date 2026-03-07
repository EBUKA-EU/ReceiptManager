-- Enforce required receipt fields at the database layer.
-- This migration keeps existing environments safe while enforcing constraints for all new writes.

-- Backfill legacy empty categories to a valid default so we can fully validate category constraint.
update public.receipts
set category = 'Other'
where category is null or btrim(category) = '';

-- Recreate constraints idempotently.
alter table public.receipts
  drop constraint if exists receipts_category_required_chk;

alter table public.receipts
  drop constraint if exists receipts_receipt_image_url_required_chk;

-- Category must always be present and non-blank.
alter table public.receipts
  add constraint receipts_category_required_chk
  check (category is not null and btrim(category) <> '') not valid;

-- Receipt file path must always be present and non-blank.
-- Added as NOT VALID first so legacy rows can be handled safely.
alter table public.receipts
  add constraint receipts_receipt_image_url_required_chk
  check (receipt_image_url is not null and btrim(receipt_image_url) <> '') not valid;

-- Category is now backfilled, so validate this constraint immediately.
alter table public.receipts
  validate constraint receipts_category_required_chk;

-- Validate receipt file constraint only when legacy data is already compliant.
-- Even when not validated, this constraint still applies to new INSERT/UPDATE operations.
do $$
begin
  if not exists (
    select 1
    from public.receipts
    where receipt_image_url is null or btrim(receipt_image_url) = ''
  ) then
    alter table public.receipts
      validate constraint receipts_receipt_image_url_required_chk;
  end if;
end
$$;

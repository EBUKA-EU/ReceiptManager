-- Record receipts in Canadian dollars.
--
-- The receipts table defaulted to USD, and the app never let users choose a
-- currency, so every receipt was saved as USD by default. This makes CAD the
-- default and changes existing USD receipts to CAD. Amounts are not converted:
-- they were always entered as Canadian dollar values.
--
-- The app already saves new receipts as CAD, so this can be run at any time.

begin;

alter table public.receipts alter column currency set default 'CAD';

-- Keep each receipt's "last updated" time unchanged by this correction.
alter table public.receipts disable trigger set_receipts_updated_at;

update public.receipts set currency = 'CAD' where currency = 'USD';

alter table public.receipts enable trigger set_receipts_updated_at;

commit;

-- Delete contact messages 12 months after they were sent, as the privacy
-- policy says. They hold the sender's name, email, IP address and browser type.
--
-- A daily job is used rather than a trigger on new messages, so old ones are
-- removed on time even when nobody writes in. Safe to run more than once:
-- scheduling a job under the same name replaces it.

begin;

create extension if not exists pg_cron with schema pg_catalog;

-- Every day at 08:30 UTC.
select cron.schedule(
  'delete-old-contact-messages',
  '30 8 * * *',
  $$delete from public.contact_messages where created_at < now() - interval '12 months'$$
);

commit;

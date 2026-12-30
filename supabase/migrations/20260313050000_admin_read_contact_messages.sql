-- Allow admins/owners to read contact messages via the authorize() function.
drop policy if exists "Admins can read contact messages" on public.contact_messages;
create policy "Admins can read contact messages"
  on public.contact_messages
  for select
  to authenticated
  using ((select public.authorize('admin.dashboard.read')));

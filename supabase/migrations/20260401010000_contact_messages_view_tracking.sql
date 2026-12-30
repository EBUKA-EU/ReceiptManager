-- Track the authenticated user who submitted a contact message (null = guest).
-- Track when an admin first views a message so the inbox can show an unread count.

alter table public.contact_messages
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists read_at timestamptz;

-- Admins need UPDATE access to mark messages as read and change status.
-- The existing SELECT policy already gates reads to admins via authorize().
drop policy if exists "Admins can update contact messages" on public.contact_messages;
create policy "Admins can update contact messages"
  on public.contact_messages
  for update
  to authenticated
  using ((select public.authorize('admin.dashboard.read')))
  with check ((select public.authorize('admin.dashboard.read')));

-- Track whether a contact message was submitted by an authenticated user or a guest.
-- user_id is null for guest (unauthenticated) submissions.
-- ON DELETE SET NULL ensures the column goes null if the user account is later deleted.
alter table public.contact_messages
  add column if not exists user_id uuid references auth.users(id) on delete set null;

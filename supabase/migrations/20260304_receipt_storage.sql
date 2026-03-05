-- Receipt Manager storage setup for receipt file uploads
-- Creates a private storage bucket and applies strict RLS policies.

insert into storage.buckets (id, name, public)
values ('receipts-private', 'receipts-private', false)
on conflict (id) do update
set public = excluded.public;

-- Users can upload into their own top-level folder only: {auth.uid()}/...
drop policy if exists "Users can upload own receipt files" on storage.objects;
create policy "Users can upload own receipt files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users can read files only from their own folder in the private bucket.
drop policy if exists "Users can read own receipt files" on storage.objects;
create policy "Users can read own receipt files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users can update files only in their own folder.
drop policy if exists "Users can update own receipt files" on storage.objects;
create policy "Users can update own receipt files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users can delete files only in their own folder.
drop policy if exists "Users can delete own receipt files" on storage.objects;
create policy "Users can delete own receipt files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

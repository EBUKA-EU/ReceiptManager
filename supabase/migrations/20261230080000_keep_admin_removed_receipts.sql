-- Stop users from permanently deleting a receipt that an admin has removed.
--
-- The app already hides these receipts, but a signed-in user could still
-- delete the row, or delete or overwrite its file, through the Supabase API.
-- That would erase the record the admin acted on and make a restore impossible.
--
-- Admins keep their own delete rule. Deleting a whole account still removes
-- everything, because the server does that with the service role.

begin;

drop policy if exists "Users can delete own receipts" on public.receipts;
create policy "Users can delete own receipts"
  on public.receipts
  for delete
  using (auth.uid() = user_id and deleted_at is null);

drop policy if exists "Users can update own receipt files" on storage.objects;
create policy "Users can update own receipt files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1
      from public.receipts r
      where r.user_id = auth.uid()
        and r.receipt_image_url = objects.name
        and r.deleted_at is not null
    )
  )
  with check (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own receipt files" on storage.objects;
create policy "Users can delete own receipt files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'receipts-private'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1
      from public.receipts r
      where r.user_id = auth.uid()
        and r.receipt_image_url = objects.name
        and r.deleted_at is not null
    )
  );

commit;

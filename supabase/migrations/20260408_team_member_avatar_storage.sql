-- Allows owners to upload, update, and delete team member avatars
-- stored under the team-members/ prefix in the avatars bucket.
-- The existing user-scoped policies only cover paths like {user_id}/...
-- This separate policy covers the team-members/{memberId}.{ext} path.

drop policy if exists "Owners can upload team member avatars" on storage.objects;
create policy "Owners can upload team member avatars"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = 'team-members'
    and exists (
      select 1 from public.profiles
      where id = auth.uid()
      and role = 'owner'
    )
  );

drop policy if exists "Owners can update team member avatars" on storage.objects;
create policy "Owners can update team member avatars"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = 'team-members'
    and exists (
      select 1 from public.profiles
      where id = auth.uid()
      and role = 'owner'
    )
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = 'team-members'
  );

drop policy if exists "Owners can delete team member avatars" on storage.objects;
create policy "Owners can delete team member avatars"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = 'team-members'
    and exists (
      select 1 from public.profiles
      where id = auth.uid()
      and role = 'owner'
    )
  );

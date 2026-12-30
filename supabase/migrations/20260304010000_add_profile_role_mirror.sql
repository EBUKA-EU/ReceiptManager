-- Mirror auth app_metadata role into public.profiles.role.
-- Source of truth remains auth.users.raw_app_meta_data ->> 'role'.

alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'admin', 'owner'));

update public.profiles p
set role = coalesce(nullif(u.raw_app_meta_data ->> 'role', ''), 'user')
from auth.users u
where u.id = p.id;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'user')
  )
  on conflict (id) do update
    set role = excluded.role,
        full_name = coalesce(public.profiles.full_name, excluded.full_name);

  return new;
end;
$$;

create or replace function public.sync_profile_role_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set role = coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'user')
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_role_updated on auth.users;
create trigger on_auth_user_role_updated
  after update of raw_app_meta_data on auth.users
  for each row
  when (old.raw_app_meta_data is distinct from new.raw_app_meta_data)
  execute procedure public.sync_profile_role_from_auth();

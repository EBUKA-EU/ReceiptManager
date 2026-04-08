-- ============================================================================
-- Team Members: public-facing team data for the About page.
-- Each row references a registered user (profiles). Owners are
-- auto-enrolled as team members via trigger.
-- ============================================================================

-- 1. Table -------------------------------------------------------------------
create table if not exists public.team_members (
  id            uuid default gen_random_uuid() primary key,
  user_id       uuid references public.profiles(id) on delete cascade not null unique,
  display_name  text not null,
  title         text not null default 'Team Member',
  bio           text,
  avatar_url    text,
  display_order int  not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.team_members is
  'Public team roster displayed on the About page. Each row is linked to a registered user.';

-- 2. Index for fast ordered display ------------------------------------------
create index if not exists idx_team_members_display_order
  on public.team_members (display_order asc);

-- 3. Auto-update updated_at -------------------------------------------------
create or replace function public.handle_team_member_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_team_member_updated_at on public.team_members;
create trigger set_team_member_updated_at
  before update on public.team_members
  for each row
  execute procedure public.handle_team_member_updated_at();

-- 4. Auto-enroll owners as team members --------------------------------------
--    When profiles.role is updated to 'owner', insert a team_members row
--    using the user's profile data (if not already a member).
create or replace function public.handle_owner_team_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only act when role changes TO 'owner'
  if new.role = 'owner' and (old.role is distinct from 'owner') then
    insert into public.team_members (user_id, display_name, title, avatar_url)
    values (
      new.id,
      coalesce(new.full_name, 'Team Member'),
      'Owner',
      new.avatar_url
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_profile_role_owner_enroll on public.profiles;
create trigger on_profile_role_owner_enroll
  after update of role on public.profiles
  for each row
  execute procedure public.handle_owner_team_member();

-- 5. RLS ---------------------------------------------------------------------
alter table public.team_members enable row level security;

-- Anyone (including unauthenticated visitors) can read active team members.
-- The About page is a public marketing page.
create policy "Anyone can read active team members"
  on public.team_members
  for select
  to anon, authenticated
  using (is_active = true);

-- Only owners can manage team members (insert / update / delete).
create policy "Owners can manage team members"
  on public.team_members
  for all
  to authenticated
  using  ((auth.jwt() ->> 'user_role') = 'owner')
  with check ((auth.jwt() ->> 'user_role') = 'owner');

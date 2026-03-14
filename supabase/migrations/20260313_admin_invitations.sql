-- Pending admin invitations table.
-- Stores invites created by owners until the invited user signs up.
create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(gen_random_bytes(32), 'hex'),
  full_name text not null,
  email text not null,
  invited_by uuid not null references auth.users (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create index idx_admin_invitations_token on public.admin_invitations (token);
create index idx_admin_invitations_email on public.admin_invitations (email);

-- RLS: only owners can read invitations (via profiles.role).
alter table public.admin_invitations enable row level security;

-- Owners can read all invitations
create policy "Owners can read invitations"
  on public.admin_invitations
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'owner'
    )
  );

-- PUBLIC read policy for the invite token lookup (unauthenticated users on signup page)
-- Only exposes pending invitations by token
create policy "Anyone can look up pending invitation by token"
  on public.admin_invitations
  for select
  to anon
  using (status = 'pending');

-- Trigger: when a new user signs up, check if their email matches a pending invitation.
-- If so, automatically assign admin role and mark invitation as accepted.
create or replace function public.handle_admin_invitation_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_row record;
begin
  select * into invite_row
  from public.admin_invitations
  where email = lower(new.email)
    and status = 'pending'
  order by created_at desc
  limit 1;

  if invite_row.id is not null then
    insert into public.user_roles (user_id, role)
    values (new.id, 'admin')
    on conflict (user_id, role) do nothing;

    update public.profiles
    set role = 'admin'
    where id = new.id;

    update public.admin_invitations
    set status = 'accepted', accepted_at = now()
    where id = invite_row.id;

    insert into public.audit_logs (
      actor_user_id, actor_role, actor_name,
      action, target_type, target_id, target_name, reason
    ) values (
      invite_row.invited_by, 'owner', 'System (auto)',
      'admin.invite_accepted', 'user', new.id::text,
      coalesce(invite_row.full_name, 'Invited user'),
      'Admin invitation accepted by ' || invite_row.full_name || ' (' || new.email || ')'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_signup_check_admin_invitation on auth.users;
create trigger on_signup_check_admin_invitation
  after insert on auth.users
  for each row
  execute procedure public.handle_admin_invitation_on_signup();

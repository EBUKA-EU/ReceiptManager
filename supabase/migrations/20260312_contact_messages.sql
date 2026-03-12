-- Contact form submissions storage.
-- Messages are inserted by server-side API using the service role key.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  email text not null check (btrim(email) <> ''),
  message text not null check (btrim(message) <> ''),
  status text not null default 'new' check (status in ('new', 'resolved')),
  source_ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created_at on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

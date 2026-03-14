-- ============================================================================
-- Phase 3: Audit log table + soft-delete columns on receipts.
-- ============================================================================

-- 1. Audit logs (append-only) ------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users (id) on delete set null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text not null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_actor on public.audit_logs (actor_user_id);
create index if not exists idx_audit_logs_action on public.audit_logs (action);
create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);

comment on table public.audit_logs is 'Immutable audit trail for sensitive admin and user actions.';

alter table public.audit_logs enable row level security;

-- Only admins/owners can read audit logs
drop policy if exists "Admins can read audit logs" on public.audit_logs;
create policy "Admins can read audit logs"
  on public.audit_logs
  for select
  to authenticated
  using ((select public.authorize('admin.dashboard.read')));

-- Only service role or server-side code inserts audit logs.
drop policy if exists "Service role inserts audit logs" on public.audit_logs;
create policy "Service role inserts audit logs"
  on public.audit_logs
  for insert
  to service_role
  with check (true);

-- 2. Soft-delete columns on receipts ----------------------------------------
alter table public.receipts
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users (id) on delete set null,
  add column if not exists delete_reason text;

-- Index for efficient filtering of active receipts
create index if not exists idx_receipts_deleted_at on public.receipts (deleted_at)
  where deleted_at is null;

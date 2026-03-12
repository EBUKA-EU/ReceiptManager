# Admin RBAC and Audit Implementation (Production Draft)

This document defines a production-grade implementation plan for admin roles, permissions, and audit logging in this Receipt Manager project.

It is tailored to the current architecture:
- Next.js App Router
- Supabase Auth + Postgres + RLS
- Existing role checks in `lib/supabase/proxy.ts` and `app/(admin)/admin/dashboard/page.tsx`

## 1. Security Objectives

- Protect all admin-only surfaces server-side.
- Enforce least privilege through permissions, not only role labels.
- Prevent regular admins from managing other admins.
- Prevent regular admins from creating new admins.
- Record immutable audit trails for sensitive actions.
- Keep user self-service flows simple and safe.

## 2. Current State (As of March 2026)

Implemented today:
- Protected route prefixes in `lib/supabase/proxy.ts` include `/admin`.
- Server-side redirect for non-admin users on the admin dashboard page.
- Core table-level RLS on `profiles` and `receipts`.
- Role mirrored into `public.profiles.role` from auth metadata.

Gaps to close:
- No permission table model (`role -> permissions`).
- No `authorize(permission)` helper used in RLS.
- No custom access token hook for JWT claim consistency.
- No owner/super-admin separation for governance.
- No dedicated audit log table for admin and sensitive user actions.
- No formal admin API routes for user moderation and role governance.

## 3. Role and Governance Model

Use three roles:
- `user`: normal self-service usage.
- `admin`: operational moderation/support role.
- `owner`: identity governance role.

Governance policy:
- `admin` can manage non-admin user records and receipts.
- `admin` cannot change any admin or owner role/profile state.
- `admin` cannot promote or demote users to/from admin.
- `owner` is the only role allowed to grant/revoke admin privileges.

Real-world operator guidance:
- Keep owner accounts minimal (1-3 trusted people).
- Prefer owner assignment through backoffice or secure runbook, not client UI.
- Require approval process for role elevation in production.

## 4. Permission Model

Define `app_permission` enum values at minimum:
- `admin.dashboard.read`
- `profiles.read.non_admin`
- `profiles.update.non_admin`
- `receipts.read.all`
- `receipts.update.all`
- `receipts.delete.all`
- `users.role.assign.admin`
- `users.role.revoke.admin`

Role assignment baseline:
- `user`: no global permissions.
- `admin`: dashboard + non-admin profile management + global receipt moderation.
- `owner`: all permissions.

## 5. Database Schema Additions

Create:
- `public.app_role` enum (`user`, `admin`, `owner`)
- `public.app_permission` enum
- `public.user_roles (user_id, role)`
- `public.role_permissions (role, permission)`

Notes:
- Keep `unique (user_id, role)` on `user_roles`.
- Keep `unique (role, permission)` on `role_permissions`.
- Backfill existing `profiles.role` users into `user_roles`.
- Default new users to role `user`.

## 6. JWT Claims via Supabase Auth Hook

Implement `public.custom_access_token_hook(event jsonb)`:
- Read role from `public.user_roles` for `event->>'user_id'`.
- Write the role into the `event` JSON at path `{claims,user_role}` so that the resulting JWT contains a top-level claim `user_role` (readable in SQL as `auth.jwt() ->> 'user_role'`).
- Return the mutated `event` JSON from the hook.

Hardening requirements:
- `grant execute` on hook to `supabase_auth_admin` only.
- Revoke execute from `authenticated`, `anon`, `public`.
- Grant only the minimum table permissions needed by the hook.

Operational note:
- Role changes require token refresh (sign out/in or session refresh) before claims update client-side.

## 7. Authorization Function

Create `public.authorize(requested_permission app_permission)` as:
- `security definer`
- `stable`
- explicit `set search_path = ''`
- read `auth.jwt() ->> 'user_role'`
- return whether that role owns the requested permission in `public.role_permissions`

Usage pattern in policies:
- `using ((select public.authorize('receipts.read.all')))`

## 8. RLS Strategy

### 8.1 Profiles

Policies should allow:
- user reads own profile (`auth.uid() = id`)
- user updates own profile (safe columns only)
- admin reads/updates only non-admin targets
- owner reads/updates all

Critical rule:
- Any admin update policy must block target rows where role in (`admin`, `owner`).

### 8.2 Receipts

Policies should allow:
- user CRUD own receipts
- admin read/update all receipts
- admin delete all receipts only with app-level reason enforcement
- owner full access

Recommended deletion model:
- Soft delete preferred:
  - `deleted_at timestamptz`
  - `deleted_by uuid`
  - `delete_reason text`

### 8.3 Storage Objects

For `receipts-private` bucket:
- user can access own folder only
- admin/owner can read all for moderation use cases (if required)
- delete operations for admin must map to permission checks and be audited

## 9. API and Server Enforcement

Keep all sensitive operations on server routes/actions.

Add admin endpoints:
- `GET /api/admin/users`
  - admin can list non-admin users
  - owner can list all
- `PATCH /api/admin/users/<id>`
  - admin can update non-admin users only
- `POST /api/admin/users/<id>/role`
  - owner only
- `POST /api/admin/receipts/<id>/delete`
  - permission required, soft delete required, reason required

Rules for every endpoint:
- Verify auth session.
- Resolve role from JWT claim with safe fallback.
- Verify explicit permission.
- Verify target constraints (for example, non-admin target only).
- Write audit log row before returning success.

## 10. Audit Logging

Create `public.audit_logs` table:
- `id uuid primary key`
- `actor_user_id uuid not null`
- `actor_role text not null`
- `action text not null`
- `target_type text not null`
- `target_id text not null`
- `reason text null`
- `metadata jsonb not null default '{}'::jsonb`
- `created_at timestamptz not null default now()`

Log these minimum events:
- admin receipt deletion/restoration
- admin profile edits
- role grant/revoke
- account deletion request/confirm

Retention guidance:
- Keep security/audit logs longer than product analytics logs.
- Treat audit logs as append-only for normal operators.

## 11. UX and Product Rules

- Show clear authorization errors (403) when blocked.
- Require reason input for moderation deletes.
- Show "admin cannot modify admin" message to prevent confusion.
- For role change UI, hide controls from non-owner roles.

## 12. Testing Plan

Automated tests to add:
- non-admin blocked from `/admin/*`
- admin allowed on dashboard but blocked from admin-target edits
- admin can delete non-admin receipts with reason
- admin cannot promote user to admin
- owner can grant/revoke admin
- RLS checks for each role path

Manual checks:
- Sign in as `user`, `admin`, `owner`
- Verify token-refresh behavior after role changes
- Verify audit rows for all sensitive actions

## 13. Migration Plan (Incremental)

Phase 1 (foundation):
- Add RBAC schema and seed permissions.
- Add access token hook.
- Add `authorize()`.

Phase 2 (policy rewrite):
- Update profiles, receipts, and storage RLS with permission checks.
- Add non-admin target restrictions.

Phase 3 (audit + API):
- Add `audit_logs` table.
- Add admin/owner server endpoints.
- Enforce reason-required deletion.

Phase 4 (UI + tests):
- Add role-aware controls in admin UI.
- Add automated policy and route tests.

## 14. Practical Next Steps for This Project

1. Create a migration for RBAC foundation (`app_role`, `app_permission`, `user_roles`, `role_permissions`, seed data).
2. Create a migration for auth hook + grants and enable it in Supabase dashboard.
3. Create a migration adding `authorize()` and rewrite existing RLS policies to use it.
4. Add `owner` role and update role resolution code paths.
5. Add `audit_logs` table and route-level log writes.
6. Implement admin API routes with target-role safeguards.
7. Convert receipt delete to soft-delete workflow.
8. Add integration tests for role/permission boundaries.

## 15. Non-Goals For Current Sprint

- Full enterprise workflow approvals inside app UI.
- External SIEM integrations.
- Multi-tenant org-scoped RBAC.

These can be added after core RBAC and audit controls are stable.

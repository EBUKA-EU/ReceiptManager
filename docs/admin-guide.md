# Admin Guide

How the admin and owner areas work and how access to them is protected. The [RBAC implementation plan](admin-rbac-implementation.md) is the original design from before this was built.

## Roles

| Role      | Can do                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------- |
| **User**  | Manage their own receipts, profile and plan                                                        |
| **Admin** | Everything a user can, plus view users, remove and restore receipts, read audit logs and messages  |
| **Owner** | Everything an admin can, plus manage admins, team members and plans                                |

Admins cannot edit other admins or owners. An owner's role cannot be changed through the app.

To make the first owner, see [Supabase setup](supabase-setup.md#make-yourself-the-owner).

## Pages

| Area           | Path                                                 | Who    |
| -------------- | ---------------------------------------------------- | ------ |
| Overview       | `/admin/dashboard`                                   | Admins |
| Receipts       | `/admin/receipts`                                    | Admins |
| Users          | `/admin/users`, `/admin/user-management`             | Admins |
| Activity, logs | `/admin/activity`, `/admin/audit-logs`               | Admins |
| Messages       | `/admin/contact-messages`                            | Admins |
| Owner overview | `/owner/dashboard`                                   | Owner  |
| Team members   | `/owner/team-members`                                | Owner  |
| Roles, admins  | `/admin/owner/role-management`, `/admin/owner/admin-accounts` | Owner  |

The sidebar is set up in [config/navigation.ts](../config/navigation.ts). It only hides links; it does not protect pages.

## How Access Is Protected

Every layer checks on the server:

1. **Requests:** [proxy.ts](../proxy.ts) and [lib/supabase/proxy.ts](../lib/supabase/proxy.ts) send signed-out visitors to the login page and apply the inactivity timeouts.
2. **Pages:** the [admin layout](<../app/(admin)/layout.tsx>) turns away anyone who is not an admin or owner. Owner pages also check for the owner role.
3. **API routes:** each route in [app/api/admin](../app/api/admin) checks the caller's role itself.
4. **Database:** row level security checks permissions with `public.authorize(...)`, using the `user_role` claim in the user's token. It still applies if a route has a bug, except in code that uses the service role key.

Roles are stored in `public.user_roles`, and `public.role_permissions` lists what each role may do. Never decide access from `user_metadata`, which users can edit themselves.

## Removing Receipts

An admin must give a reason to remove a receipt. The receipt is hidden from the user, not deleted, and an admin can restore it. The user cannot edit, restore or permanently delete it. Removals and restores are recorded in the audit log.

## Adding an Admin Feature

- [ ] Check the role in the page **and** in the API route, using `resolveUserRole` and `isAdminOrOwner` from [lib/supabase/roles.ts](../lib/supabase/roles.ts)
- [ ] Use the caller's own Supabase session where possible, so database rules still apply
- [ ] If you need the service role key, check the role first and limit the query to what is needed
- [ ] Record sensitive actions in the audit log
- [ ] Test that normal users are refused, and that admins are refused owner actions

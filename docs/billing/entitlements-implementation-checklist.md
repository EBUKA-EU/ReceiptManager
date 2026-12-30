# Entitlements Implementation Checklist

This checklist maps the Free, Premium, and Enterprise entitlement policy to concrete implementation work in this repository.

Primary policy reference:

- docs/billing/free-vs-premium-entitlements.md

## 1. Current Baseline in This Repo

- Pricing UI has Free, Pro, Enterprise cards: app/(marketing)/pricing/page.tsx
- Pro maps to Premium in billing logic
- Subscription section in profile is placeholder: app/profile/page.tsx
- Receipt APIs exist and require auth, but do not enforce plan limits: app/api/receipts/route.ts
- No Stripe SDK dependency yet: package.json
- No Stripe routes yet:
  - app/api/checkout/route.ts (missing)
  - app/api/webhooks/stripe/route.ts (missing)

## 2. Database Implementation Checklist

Current schema references:

- profiles table exists: supabase/migrations/20260302010000_init_receipt_manager.sql
- profiles.role mirror exists for RBAC: supabase/migrations/20260304010000_add_profile_role_mirror.sql

Required new migration tasks:

- [ ] Create public.subscriptions table with:
  - id uuid primary key default gen_random_uuid()
  - user_id uuid not null references auth.users(id) on delete cascade
  - stripe_customer_id text
  - stripe_subscription_id text unique
  - plan text not null check (plan in ('free', 'premium', 'enterprise'))
  - status text not null check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete'))
  - current_period_end timestamptz
  - created_at timestamptz not null default now()
  - updated_at timestamptz not null default now()
- [ ] Create unique index on subscriptions(user_id)
- [ ] Enable RLS on subscriptions
- [ ] Add policies:
  - User can read own subscription
  - Service role can upsert subscription from webhook
  - Admin/owner read policy if needed for dashboard visibility
- [ ] Add updated_at trigger for subscriptions

Optional denormalization for fast checks:

- [ ] Add profiles.billing_plan text default 'free'
- [ ] Add profiles.subscription_status text default 'inactive'
- [ ] Keep subscriptions as source of truth; denormalized profile fields are cache only

## 3. Server Helper and Guard Checklist

Add a dedicated entitlement helper module:

- [ ] Create lib/billing/entitlements.ts
- [ ] Implement getUserEntitlements(userId) return shape:
  - plan: free | premium | enterprise
  - receiptLimit: number
  - premiumFeatures: boolean
  - enterpriseFeatures: boolean
- [ ] Implement requirePaid(entitlements)
- [ ] Implement requireEnterprise(entitlements)
- [ ] Implement requireUnderReceiptLimit(userId, entitlements)

Guard behavior:

- [ ] Paid guard returns HTTP 403 with Premium subscription required
- [ ] Enterprise guard returns HTTP 403 with Enterprise subscription required
- [ ] Free limit guard returns HTTP 403 with Premium subscription required when monthly limit reached

## 4. API Route Mapping Checklist

### 4.1 Existing Routes to Update

- [ ] app/api/receipts/route.ts
  - Enforce monthly free-tier receipt limit (22)
  - Keep ownership and auth checks unchanged
- [ ] app/api/receipts/[receiptId]/route.ts
  - Keep edit/delete available across all plans (no paid gate)
- [ ] app/profile/page.tsx
  - Replace placeholder with real plan and status from subscriptions
- [ ] app/(marketing)/pricing/page.tsx
  - Wire Upgrade to Pro and Contact Sales to real flows

### 4.2 New Routes to Add

- [ ] app/api/checkout/route.ts
  - Create Stripe checkout session for premium or enterprise purchase
  - Validate authenticated user before creating session
- [ ] app/api/webhooks/stripe/route.ts
  - Verify Stripe signature
  - Upsert subscriptions table from Stripe events
- [ ] app/api/billing/portal/route.ts
  - Create Stripe customer portal session
- [ ] app/api/export/receipts/route.ts
  - Premium and enterprise only
- [ ] app/api/analytics/advanced/route.ts
  - Premium and enterprise only
- [ ] app/api/enterprise/api-keys/route.ts
  - Enterprise only

## 5. Stripe Event to Data Sync Checklist

Webhook route:

- [ ] POST /api/webhooks/stripe

Event handling map:

- [ ] checkout.session.completed
  - Resolve user_id from metadata
  - Set plan based on purchased price id
  - Set status active
- [ ] invoice.payment_succeeded
  - Refresh status active and current_period_end
- [ ] invoice.payment_failed
  - Set status past_due
- [ ] customer.subscription.updated
  - Handle premium to enterprise and enterprise to premium transitions
- [ ] customer.subscription.deleted
  - Downgrade to free and status canceled

## 6. UI Entitlement Mapping Checklist

Free user behavior:

- [ ] Receipt create form shows limit usage indicator
- [ ] Upgrade prompt appears when user reaches 22 receipts in billing cycle
- [ ] Premium-only CTAs navigate to pricing or checkout

Premium user behavior:

- [ ] Access to export and advanced analytics
- [ ] Unlimited receipt creation

Enterprise user behavior:

- [ ] Access to enterprise-only features (team, API, SLA-facing settings)
- [ ] Enterprise upgrade prompt shown for premium users on enterprise-only pages

## 7. Admin Dashboard Mapping Checklist

Existing admin routes and dashboards:

- app/(admin)/admin/dashboard/page.tsx
- app/(admin)/owner/dashboard/page.tsx

Required additions:

- [ ] Include subscription columns in admin user tables:
  - plan
  - status
  - current_period_end
- [ ] Ensure admin view is read-only for billing lifecycle fields
- [ ] Keep Stripe as source of truth for mutation

## 8. Security and RLS Checklist

- [ ] Do not trust client-side entitlement checks
- [ ] Verify Stripe webhook signatures
- [ ] Restrict subscription row reads by user_id and role
- [ ] Use service-role context only in secure server routes
- [ ] Audit-log plan changes originating from webhook events

## 9. Testing Checklist

Unit tests:

- [ ] Entitlement resolver returns correct plan/flags for each status and plan pair
- [ ] Guard helpers return expected errors

API tests:

- [ ] Free user can create receipts below limit
- [ ] Free user blocked at limit
- [ ] Premium user has unlimited create
- [ ] Premium user can access export/analytics
- [ ] Premium user blocked from enterprise-only route
- [ ] Enterprise user can access enterprise routes
- [ ] Downgrade from enterprise to premium removes enterprise access immediately

Webhook tests:

- [ ] Signature verification rejects invalid payload
- [ ] Each Stripe event updates subscription row correctly

## 10. Suggested Implementation Order

1. Database migration for subscriptions and RLS
2. Entitlement resolver and guard helpers
3. Checkout and webhook routes
4. Receipt limit enforcement in app/api/receipts/route.ts
5. Premium and enterprise route guards
6. Profile and pricing UI wiring
7. Admin subscription visibility
8. Automated tests

## 11. Ready-to-Paste Sprint Issue

## Task Title

Implement Billing Entitlements (Free, Premium, Enterprise)

## Task Description

Implement plan-driven entitlement enforcement across database, API routes, and UI based on docs/billing/free-vs-premium-entitlements.md and docs/billing/entitlements-implementation-checklist.md. This includes Stripe sync, receipt limits, paid guards, and enterprise-only route protection.

## Sprint

Sprint #: 4

## Size Estimate

- [ ] S (small - a few hours)
- [ ] M (medium - a day or two)
- [x] L (large - several days)
- [ ] XL (extra large - needs to be broken down further)

## Acceptance Criteria

- [ ] Subscriptions table and RLS policies are migrated and deployed.
- [ ] Stripe checkout and webhook routes sync plan and status for free, premium, and enterprise users.
- [ ] Free users are blocked at 22 monthly receipts while paid plans are unlimited.
- [ ] Premium routes require paid entitlement and enterprise routes require enterprise entitlement.
- [ ] Profile and admin dashboard show plan/status/current period end from real data.
- [ ] Automated tests cover free, premium, enterprise, and downgrade transitions.

## Related Feature / Epic

Related to: #___

## Additional Notes

- Pro naming in UI maps to premium in billing logic.
- Keep Stripe as source of truth for subscription lifecycle updates.
- Keep entitlement enforcement server-side only.

## 12. Split Sprint 4 Issues (Dependency Ordered)

Use these four issues instead of one large issue.

### Issue 1 - Database Foundation (Blocker)

## Task Title

Create Subscription Schema and RLS Policies

## Task Description

Add a Supabase migration that introduces subscription lifecycle storage for free, premium, and enterprise plans. Implement RLS and indexes so billing state is secure and queryable by user and admin contexts.

## Sprint

Sprint #: 4

## Size Estimate

- [ ] S (small - a few hours)
- [x] M (medium - a day or two)
- [ ] L (large - several days)
- [ ] XL (extra large - needs to be broken down further)

## Acceptance Criteria

- [ ] `public.subscriptions` table exists with plan, status, Stripe ids, period fields, and timestamps.
- [ ] RLS is enabled with user-read and secure server-write policies.
- [ ] Indexes and constraints are in place for `user_id` and `stripe_subscription_id`.

## Related Feature / Epic

Related to: #___

## Additional Notes

- Must ship before checkout/webhook implementation.
- Keep `plan` values aligned with `free | premium | enterprise`.

### Issue 2 - Stripe Lifecycle Sync

## Task Title

Implement Stripe Checkout and Webhook Plan Sync

## Task Description

Implement billing lifecycle endpoints for checkout and Stripe webhook processing. Persist subscription changes from Stripe events into `public.subscriptions` and keep Stripe as source of truth.

## Sprint

Sprint #: 4

## Size Estimate

- [ ] S (small - a few hours)
- [ ] M (medium - a day or two)
- [x] L (large - several days)
- [ ] XL (extra large - needs to be broken down further)

## Acceptance Criteria

- [ ] `POST /api/checkout` creates Stripe checkout sessions for Premium and Enterprise plans.
- [ ] `POST /api/webhooks/stripe` verifies signatures and handles checkout/session/subscription invoice events.
- [ ] Webhook upserts plan and status transitions correctly (free, premium, enterprise, downgrade).

## Related Feature / Epic

Related to: #___

## Additional Notes

- Depends on Issue 1.
- Include `customer.subscription.updated` handling for plan switches.

### Issue 3 - Entitlement Guards and Route Enforcement

## Task Title

Enforce Plan Entitlements in API Routes

## Task Description

Add entitlement resolver and guard helpers, then enforce limits and paid-tier checks across core routes. Free users must be limited to 22 monthly receipts; paid and enterprise checks must be server-side.

## Sprint

Sprint #: 4

## Size Estimate

- [ ] S (small - a few hours)
- [x] M (medium - a day or two)
- [ ] L (large - several days)
- [ ] XL (extra large - needs to be broken down further)

## Acceptance Criteria

- [ ] `getUserEntitlements` returns correct plan and feature flags.
- [ ] `app/api/receipts/route.ts` blocks Free users at 22 monthly creations.
- [ ] Premium-only and Enterprise-only routes return HTTP 403 for unauthorized plans.

## Related Feature / Epic

Related to: #___

## Additional Notes

- Depends on Issue 1 and Issue 2.
- Keep all gating logic server-side, never client-only.

### Issue 4 - UI Binding, Admin Visibility, and Test Coverage

## Task Title

Wire Billing UI and Add Entitlement Test Coverage

## Task Description

Connect profile/pricing/admin UI to real subscription data and add tests for Free, Premium, and Enterprise access behavior including downgrade transitions.

## Sprint

Sprint #: 4

## Size Estimate

- [ ] S (small - a few hours)
- [ ] M (medium - a day or two)
- [x] L (large - several days)
- [ ] XL (extra large - needs to be broken down further)

## Acceptance Criteria

- [ ] Profile page shows real plan/status/current period end and correct upgrade options.
- [ ] Admin dashboards display subscription fields read-only.
- [ ] Tests cover Free limit enforcement, paid access, enterprise-only access, and downgrade behavior.

## Related Feature / Epic

Related to: #___

## Additional Notes

- Depends on Issue 2 and Issue 3.
- Keep "Pro" label in UI while mapping to `premium` in billing logic.

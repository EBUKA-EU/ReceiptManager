# Free vs Premium vs Enterprise Entitlements

This document defines the feature access model for Free, Premium, and Enterprise users in the Receipt Manager application.

It establishes:

- What features are available in the Free tier
- What features require a paid subscription
- How entitlements are enforced server-side
- How entitlements interact with RBAC, RLS, and billing

This document is the authoritative reference for billing-driven access control across the application.

## 1. Scope and Current Alignment

This policy is based on:

- Pricing UI in app/(marketing)/pricing/page.tsx
- Payments guidance in docs/payments.md

Current alignment decisions:

- Canonical billing model is three plans: Free, Premium, and Enterprise
- The pricing page currently shows Free, Pro, and Enterprise cards
- Pro in UI maps to Premium in entitlement logic
- Enterprise is an enforced billing tier with enterprise-only entitlements

Implementation status at time of writing:

- This is the target entitlement model
- Stripe checkout and webhook sync are not yet fully implemented
- Server-side entitlement guards must be implemented before paid-tier launch

## 2. Goals

The freemium model is designed to:

- Allow users to experience the core value of the product
- Encourage upgrade to premium through meaningful enhancements
- Ensure premium features are securely enforced server-side
- Keep the free tier functional but limited

The paid-tier system must:

- Integrate with Stripe subscriptions
- Store subscription state in the database
- Be enforced via server checks and RLS policies

## 3. Plan Tiers

The application supports three enforced plans:

| Plan | Description |
| --- | --- |
| Free | Basic receipt management |
| Premium | Unlimited receipts plus core premium features |
| Enterprise | Premium plus team and enterprise governance capabilities |

Plan state is determined by subscription status stored in the database.

## 4. Entitlement Matrix

| Feature | Free Plan | Premium Plan | Enterprise Plan |
| --- | --- | --- | --- |
| Create receipts | Yes | Yes | Yes |
| View receipts | Yes | Yes | Yes |
| Edit receipts | Yes | Yes | Yes |
| Delete receipts | Yes | Yes | Yes |
| Monthly receipt limit | 22 receipts | Unlimited | Unlimited |
| AI receipt categorization | Limited usage | Unlimited | Unlimited with priority processing |
| Export receipts (CSV/PDF) | No | Yes | Yes |
| Advanced analytics dashboard | No | Yes | Yes with org-level views |
| Priority AI processing | No | No | Yes |
| Team management | No | No | Yes |
| Shared receipt libraries | No | No | Yes |
| API access | No | No | Yes |
| Dedicated support and SLA | No | No | Yes |
| Data backup and restore | No | Yes | Yes |

## 5. Receipt Limits

Free plan users are limited to a fixed number of receipt creations per billing cycle.

Free plan limit:

- 22 receipt uploads per billing cycle

Upload counting policy:

- Uploads are counted as create events in the billing period.
- Deleted receipts still count toward the billing-period upload limit.
- Deleting a receipt does not restore an upload slot.

When the limit is reached:

- UI must show an upgrade prompt
- Receipt creation APIs must return HTTP 403 with:

{
  "error": "Premium subscription required"
}

## 6. Subscription Status Model

Subscription status should be tracked in a dedicated subscriptions table.

Recommended table:

- id uuid primary key
- user_id uuid references auth.users
- stripe_customer_id text
- stripe_subscription_id text
- plan text
- status text
- current_period_end timestamptz
- created_at timestamptz
- updated_at timestamptz

Possible statuses:

| Status | Meaning |
| --- | --- |
| active | User has valid premium subscription |
| trialing | Trial active |
| past_due | Payment failed |
| canceled | Subscription canceled |
| incomplete | Payment not completed |

Paid entitlement is granted when status is active or trialing. Effective plan is determined by the plan value.

## 7. Entitlement Resolution

Entitlements are determined by a server-side helper function, for example:

- getUserEntitlements(userId)

Expected shape:

{
  "plan": "free" | "premium" | "enterprise",
  "receiptLimit": number,
  "premiumFeatures": boolean,
  "enterpriseFeatures": boolean
}

Premium example:

{
  "plan": "premium",
  "receiptLimit": -1,
  "premiumFeatures": true
}

Enterprise example:

{
  "plan": "enterprise",
  "receiptLimit": -1,
  "premiumFeatures": true,
  "enterpriseFeatures": true
}

## 8. Server Enforcement Strategy

Paid access must never rely on client-side checks.

All premium and enterprise features are validated on the server.

| Layer | Responsibility |
| --- | --- |
| UI | Display upgrade prompts |
| Server routes | Enforce entitlements |
| Database | Enforce limits and ownership with RLS and scoped queries |
| Stripe webhook | Sync subscription status |

## 9. Paid Feature Guards

Paid routes should use shared guards, for example:

- requirePaid(user)
- requireEnterprise(user)

Behavior:

- If subscription is not active or trialing, return Premium subscription required
- If plan is not enterprise, return Enterprise subscription required

Initial usage targets:

- AI routes
- Analytics routes
- Export endpoints
- Team management routes
- Shared workspace routes
- API key provisioning routes

## 10. Receipt Limit Enforcement

Receipt creation for free users must enforce limits server-side.

Workflow:

1. Fetch user entitlements
2. Count receipts created in current billing cycle
3. Compare against plan limit
4. Reject creation if limit is exceeded

Reference logic:

- If plan is free and receiptCount is greater than or equal to 22, reject request

## 11. Stripe Integration Contract

Paid-tier status is determined by Stripe subscription lifecycle events.

Webhook route:

- POST /api/webhooks/stripe

Events to handle:

| Event | Purpose |
| --- | --- |
| checkout.session.completed | Activate subscription |
| invoice.payment_succeeded | Confirm billing |
| invoice.payment_failed | Mark subscription past_due |
| customer.subscription.updated | Handle plan changes (premium to enterprise or enterprise to premium) |
| customer.subscription.deleted | Downgrade user |

## 12. Plan Downgrade Behavior

When a paid subscription expires:

- User reverts to Free plan
- Premium and enterprise features are disabled
- Existing receipts remain accessible
- New receipt creation respects free-tier limits
- No user data is deleted

When a user changes plan without canceling:

- Enterprise to premium removes enterprise-only entitlements immediately
- Premium to enterprise grants enterprise-only entitlements immediately

## 13. Admin Visibility

Admins can view subscription data in the admin dashboard.

Displayed fields:

| Field | Description |
| --- | --- |
| user | Account owner |
| plan | Free, premium, or enterprise |
| status | Active, canceled, and related statuses |
| created_at | Subscription start date |
| current_period_end | Billing cycle end |

Rules:

- Admins and owners cannot manually mutate subscription source-of-truth state
- Stripe lifecycle events remain the source of truth

## 14. UI Upgrade Prompts

Upgrade prompts should appear when:

- Free user reaches receipt limit
- User attempts premium feature
- User on premium attempts enterprise-only feature
- User views premium analytics pages
- User attempts export

Recommended message:

Upgrade to Premium to unlock unlimited receipts and advanced analytics.

Enterprise message:

Upgrade to Enterprise to unlock team workspaces, API access, and SLA support.

## 15. Security Requirements

Paid entitlements must follow these rules:

- No premium-only authorization in client-only code
- Stripe webhooks must verify signatures
- Only server routes and server components may read authoritative subscription state
- RLS must protect subscription records

## 16. Testing Requirements

Required test scenarios:

Free users:

- Can create receipts under limit
- Cannot exceed receipt limit
- Cannot access premium routes

Premium users:

- Can create unlimited receipts
- Can access export and analytics
- Can access AI features

Enterprise users:

- Can access all premium features
- Can access team and shared workspace features
- Can access API features and enterprise-only settings

Downgrade:

- Premium expires and user becomes free
- Premium features disabled immediately
- Enterprise downgraded to premium removes enterprise-only access immediately

## 17. Future Expansion

This plan-driven model supports expansion beyond current tiers:

| Plan | Possible additions |
| --- | --- |
| Premium | Unlimited receipts plus AI |
| Enterprise | Team workspaces, API access, governance controls |
| Future Team Plus | SSO, SCIM, advanced audit exports |

The entitlement model should remain plan-driven to support expansion.

## 18. Related Documents

- docs/payments.md
- docs/billing/entitlements-implementation-checklist.md
- docs/admin-rbac-implementation.md
- docs/supabase-setup.md

## Summary

| Component | Responsibility |
| --- | --- |
| Stripe | Billing and subscription lifecycle |
| Webhooks | Sync billing state |
| Database | Store subscription status |
| Server | Enforce entitlements |
| UI | Guide users to upgrade |

This model keeps premium feature access secure, scalable, and auditable.

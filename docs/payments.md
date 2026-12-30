# Payments Guide

Pro subscriptions use [Stripe](https://docs.stripe.com). **Checkout is switched off:** `PRO_CHECKOUT_ENABLED` is `false` in [config/billing.ts](../config/billing.ts), so nobody can start a payment. Until it is switched on, the owner can give a user Pro from the admin area.

For what each plan includes, see [Free vs Premium Entitlements](billing/free-vs-premium-entitlements.md).

## How It Works

1. The user chooses Pro on `/pricing`.
2. [The checkout route](../app/api/stripe/checkout/route.ts) creates a Stripe Checkout session and sends the user to Stripe's payment page. Card details never reach this app.
3. Stripe sends the user back to `/pricing/success`.
4. Stripe calls [the webhook](../app/api/webhooks/stripe/route.ts), which updates the user's row in `public.subscriptions`.

**Only the webhook grants Pro through Stripe**, never the success page, because anyone can open that page.

Users cancel from the Subscription page in the dashboard. Pro stays active until the end of the paid period. Cancelling and the webhook work even while checkout is off, so existing subscriptions stay correct.

## Webhook Events

| Event                                      | What it means                    |
| ------------------------------------------ | -------------------------------- |
| `checkout.session.completed`               | A user has subscribed            |
| `customer.subscription.created`, `updated` | The plan, status or dates changed |
| `customer.subscription.deleted`            | The subscription has ended       |
| `invoice.payment_failed`                   | A payment did not go through     |

The webhook rejects any request without a valid Stripe signature.

## Checking the Plan

Always check the plan on the server with [lib/billing/entitlements.ts](../lib/billing/entitlements.ts). Hiding a button is not protection. The [export route](../app/api/receipts/export/route.ts) is an example of a Pro-only feature.

## Testing Locally

1. Create a Stripe account and stay in **test mode**.
2. Create a monthly Pro price and copy its price ID.
3. Add your test keys to `.env.local`:

   ```bash
   STRIPE_SECRET_KEY=
   STRIPE_PRICE_ID_PRO=
   STRIPE_WEBHOOK_SECRET=
   ```

4. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and forward events to the app. It prints the webhook secret to use above:

   ```bash
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```

5. Set `PRO_CHECKOUT_ENABLED` to `true` on your computer only. Do not commit that change.
6. Pay with a test card, any future date and any CVC:

| Card number           | Result                   |
| --------------------- | ------------------------ |
| `4242 4242 4242 4242` | Payment succeeds         |
| `4000 0000 0000 3220` | Asks for 3D Secure       |
| `4000 0000 0000 0002` | Card is declined         |

## Before Selling Pro

- [ ] The business is registered
- [ ] Live Stripe keys and the live price ID are set on the hosting platform
- [ ] A live webhook points to `/api/webhooks/stripe` and sends the events above
- [ ] Subscribe, cancel and failed payment have been tested in test mode
- [ ] `PRO_CHECKOUT_ENABLED` is set to `true`

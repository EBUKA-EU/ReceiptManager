// Billing feature switch.
//
// OFF until the business is registered: nobody can start a Stripe checkout,
// and Pro is only granted by updating public.subscriptions in the database.
// Set it back to `true`, with live Stripe keys in place, to sell Pro.
//
// The Stripe webhook and cancel routes ignore this switch on purpose, so
// subscriptions that already exist can still be cancelled and stay in sync.
export const PRO_CHECKOUT_ENABLED = false;

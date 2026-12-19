/** Statuses in which a Stripe subscription can still charge the customer. */
const LIVE_STATUSES = new Set(['active', 'trialing', 'past_due', 'incomplete']);

/**
 * True when the user already has a paid Stripe subscription that is still
 * running (or waiting on a payment), so a new checkout would charge twice.
 */
export function hasLiveSubscription(
  subscription: {
    plan_type: string;
    status: string;
    stripe_subscription_id: string | null;
  } | null
): boolean {
  return Boolean(
    subscription &&
    subscription.plan_type !== 'free' &&
    subscription.stripe_subscription_id &&
    LIVE_STATUSES.has(subscription.status)
  );
}

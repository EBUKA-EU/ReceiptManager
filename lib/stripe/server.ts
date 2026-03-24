import Stripe from 'stripe';

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

export function getStripeServerClient() {
  if (!stripeSecretKey) {
    throw new Error('Missing required environment variable: STRIPE_SECRET_KEY');
  }

  return new Stripe(stripeSecretKey, {
    apiVersion: '2025-08-27.basil',
  });
}

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

/**
 * True when the user's plan is paid through Stripe. Pro given by the owner has
 * no Stripe subscription, so it has nothing to cancel and earns no revenue.
 */
export async function hasStripeSubscription(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from('subscriptions')
    .select('stripe_subscription_id')
    .eq('user_id', userId)
    .maybeSingle();
  return Boolean(data?.stripe_subscription_id);
}

/** Shown instead of billing controls when the owner gave the user Pro. */
export const GRANTED_PRO_NOTE =
  'Pro was added to your account by the Receipt Manager team, so there is nothing to bill or cancel.';

import { NextRequest, NextResponse } from 'next/server';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { getStripeServerClient } from '@/lib/stripe/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  const authResponse = NextResponse.next();
  const supabase = createAuthedClient(request, authResponse);
  const stripe = getStripeServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Unauthorized', message: 'Authentication required.' },
      { status: 401 }
    );
  }

  const { data: subscription, error } = await supabase
    .from('subscriptions')
    .select('plan_type, status, stripe_subscription_id, cancel_at_period_end, current_period_end')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Failed to load subscription for cancelling:', error);
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Database Error', message: 'Could not cancel your subscription. Please try again.' },
      { status: 500 }
    );
  }

  if (!subscription || subscription.plan_type === 'free' || !subscription.stripe_subscription_id) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Bad Request', message: 'No active paid subscription available to cancel.' },
      { status: 400 }
    );
  }

  if (subscription.cancel_at_period_end) {
    return jsonWithAuthCookies(authResponse, {
      ok: true,
      message: 'Cancellation is already scheduled for the end of the current period.',
    });
  }

  try {
    const updated = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: true,
    });

    // Users can only read their subscription row (there is no update policy),
    // so a write with their session silently changes nothing. Record the
    // cancellation with the service role; the Stripe webhook confirms it later.
    const { error: updateError } = await createServiceRoleClient()
      .from('subscriptions')
      .update({
        cancel_at_period_end: true,
        current_period_end:
          updated.items.data[0]?.current_period_end != null
            ? new Date(updated.items.data[0].current_period_end * 1000).toISOString()
            : subscription.current_period_end,
      })
      .eq('user_id', user.id);

    if (updateError) {
      console.error('Stripe cancelled the subscription, but saving it failed:', updateError);
      return jsonWithAuthCookies(
        authResponse,
        {
          error: 'Database Error',
          message:
            'Your cancellation was sent, but this page may not show it yet. Please check again in a few minutes.',
        },
        { status: 500 }
      );
    }

    return jsonWithAuthCookies(authResponse, {
      ok: true,
      message: 'Your subscription will cancel at the end of the current billing period.',
    });
  } catch (stripeError) {
    console.error('Stripe could not cancel the subscription:', stripeError);
    return jsonWithAuthCookies(
      authResponse,
      {
        error: 'Stripe Error',
        message: 'Could not cancel your subscription. Please try again.',
      },
      { status: 500 }
    );
  }
}

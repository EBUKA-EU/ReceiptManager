import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { hasLiveSubscription } from '@/lib/stripe/subscription-state';
import { getStripeServerClient } from '@/lib/stripe/server';
import type { Database } from '@/lib/supabase/types';

const PRO_PRICE_MONTHLY_CENTS = 1900;

function createAuthedClient(request: NextRequest, response: NextResponse) {
  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });
}

export async function GET(request: NextRequest) {
  // Enforced here as well as in the UI, because this URL can be opened directly.
  if (!PRO_CHECKOUT_ENABLED) {
    const pricingUrl = request.nextUrl.clone();
    pricingUrl.pathname = '/pricing';
    pricingUrl.search = '';
    return NextResponse.redirect(pricingUrl, { status: 303 });
  }

  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);
  const stripe = getStripeServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('next', '/pricing');
    return NextResponse.redirect(redirectUrl);
  }

  const { data: existingSubscription, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('plan_type, status, stripe_subscription_id, stripe_customer_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (subscriptionError) {
    return NextResponse.json(
      {
        error: 'Database Error',
        message: 'Could not check your current plan. Please try again.',
      },
      { status: 500 }
    );
  }

  // Never start a second paid subscription: send users who already have one
  // (including one with a failed payment) to manage it instead.
  if (hasLiveSubscription(existingSubscription)) {
    const manageUrl = request.nextUrl.clone();
    manageUrl.pathname = '/dashboard/subscription';
    manageUrl.search = '';
    return NextResponse.redirect(manageUrl, { status: 303 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  const stripePriceIdPro = process.env.STRIPE_PRICE_ID_PRO;

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: user.id,
    // Reuse the user's Stripe customer when there is one, so a returning
    // subscriber does not end up with duplicate customers.
    ...(existingSubscription?.stripe_customer_id
      ? { customer: existingSubscription.stripe_customer_id }
      : { customer_email: user.email ?? undefined }),
    success_url: `${appUrl}/pricing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/pricing?checkout=cancelled`,
    allow_promotion_codes: true,
    metadata: {
      plan: 'pro',
      user_id: user.id,
    },
    subscription_data: {
      metadata: {
        plan: 'pro',
        user_id: user.id,
      },
    },
    line_items: stripePriceIdPro
      ? [
          {
            price: stripePriceIdPro,
            quantity: 1,
          },
        ]
      : [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: 'Receipt Manager Pro',
                description: 'Monthly Pro subscription for premium receipt features.',
              },
              recurring: {
                interval: 'month',
              },
              unit_amount: PRO_PRICE_MONTHLY_CENTS,
            },
            quantity: 1,
          },
        ],
  });

  if (!session.url) {
    return NextResponse.json(
      {
        error: 'Stripe Session Error',
        message: 'Stripe checkout session did not return a redirect URL.',
      },
      { status: 500 }
    );
  }

  return NextResponse.redirect(session.url, { status: 303 });
}

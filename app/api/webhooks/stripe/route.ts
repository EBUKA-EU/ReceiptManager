import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getStripeServerClient } from '@/lib/stripe/server';
import {
  getInvoiceCustomerId,
  getInvoiceSubscriptionId,
  toStoredSubscriptionStatus,
} from '@/lib/stripe/webhook-helpers';
import { supabaseServiceRoleKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database, PlanType, SubscriptionStatus } from '@/lib/supabase/types';

type PlanRow = {
  id: string;
  plan_type: PlanType;
  plan_amount: number;
};

type SubscriptionLookupRow = Pick<
  Database['public']['Tables']['subscriptions']['Row'],
  'user_id' | 'plan_type' | 'plan_amount' | 'plan_uuid' | 'cancel_at_period_end'
>;

function toIsoFromUnix(timestamp?: number | null) {
  return timestamp ? new Date(timestamp * 1000).toISOString() : null;
}

function derivePlanType(
  subscription: Stripe.Subscription,
  fallbackPlan: string | null,
  stripePriceIdPro?: string
): PlanType {
  const metadataPlan = subscription.metadata?.plan;
  if (metadataPlan === 'pro' || metadataPlan === 'enterprise' || metadataPlan === 'free') {
    return metadataPlan;
  }

  if (fallbackPlan === 'pro' || fallbackPlan === 'enterprise' || fallbackPlan === 'free') {
    return fallbackPlan;
  }

  const firstPrice = subscription.items.data[0]?.price;
  if (stripePriceIdPro && firstPrice?.id === stripePriceIdPro) {
    return 'pro';
  }

  if (firstPrice?.unit_amount === 1900) {
    return 'pro';
  }

  return 'free';
}

function getSubscriptionPeriod(subscription: Stripe.Subscription) {
  const firstItem = subscription.items.data[0];

  return {
    currentPeriodStart: toIsoFromUnix(firstItem?.current_period_start) ?? new Date().toISOString(),
    currentPeriodEnd: toIsoFromUnix(firstItem?.current_period_end),
  };
}

async function getPlanRow(supabase: ReturnType<typeof createClient<Database>>, planType: PlanType) {
  const { data, error } = await supabase
    .from('plans')
    .select('id, plan_type, plan_amount')
    .eq('plan_type', planType)
    .single();

  if (error || !data) {
    throw new Error(`Plan lookup failed for ${planType}.`);
  }

  return data as PlanRow;
}

async function upsertSubscriptionSnapshot(args: {
  supabase: ReturnType<typeof createClient<Database>>;
  userId: string;
  planType: PlanType;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string | null;
  stripeSubscriptionId?: string | null;
  stripeCustomerId?: string | null;
  cancelAtPeriodEnd?: boolean;
}) {
  const planRow = await getPlanRow(args.supabase, args.planType);

  const { error } = await args.supabase.from('subscriptions').upsert(
    {
      user_id: args.userId,
      plan_uuid: planRow.id,
      plan_type: planRow.plan_type,
      plan_amount: planRow.plan_amount,
      status: args.status,
      current_period_start: args.currentPeriodStart,
      current_period_end: args.currentPeriodEnd,
      stripe_subscription_id: args.stripeSubscriptionId ?? null,
      stripe_customer_id: args.stripeCustomerId ?? null,
      cancel_at_period_end: args.cancelAtPeriodEnd ?? false,
    },
    {
      onConflict: 'user_id',
    }
  );

  if (error) {
    throw new Error(`Subscription sync failed: ${error.message}`);
  }
}

async function getLocalSubscriptionByStripeIds(args: {
  supabase: ReturnType<typeof createClient<Database>>;
  stripeSubscriptionId?: string | null;
  stripeCustomerId?: string | null;
}) {
  if (args.stripeSubscriptionId) {
    const { data, error } = await args.supabase
      .from('subscriptions')
      .select('user_id, plan_type, plan_amount, plan_uuid, cancel_at_period_end')
      .eq('stripe_subscription_id', args.stripeSubscriptionId)
      .maybeSingle();

    if (error) {
      throw new Error(`Subscription lookup failed: ${error.message}`);
    }

    if (data) {
      return data as SubscriptionLookupRow;
    }
  }

  if (args.stripeCustomerId) {
    const { data, error } = await args.supabase
      .from('subscriptions')
      .select('user_id, plan_type, plan_amount, plan_uuid, cancel_at_period_end')
      .eq('stripe_customer_id', args.stripeCustomerId)
      .neq('plan_type', 'free')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Customer lookup failed: ${error.message}`);
    }

    if (data) {
      return data as SubscriptionLookupRow;
    }
  }

  return null;
}

export async function POST(request: Request) {
  const stripe = getStripeServerClient();
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeWebhookSecret) {
    return NextResponse.json(
      {
        error: 'Configuration Error',
        message: 'Missing STRIPE_WEBHOOK_SECRET.',
      },
      { status: 500 }
    );
  }

  const headerStore = await headers();
  const signature = headerStore.get('stripe-signature');

  if (!signature) {
    return NextResponse.json(
      {
        error: 'Bad Request',
        message: 'Missing Stripe signature header.',
      },
      { status: 400 }
    );
  }

  const payload = await request.text();

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(payload, signature, stripeWebhookSecret);
  } catch (error) {
    return NextResponse.json(
      {
        error: 'Signature Verification Failed',
        message: error instanceof Error ? error.message : 'Invalid Stripe webhook signature.',
      },
      { status: 400 }
    );
  }

  if (!supabaseServiceRoleKey) {
    return NextResponse.json(
      {
        error: 'Configuration Error',
        message: 'Missing SUPABASE_SERVICE_ROLE_KEY.',
      },
      { status: 500 }
    );
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseServiceRoleKey);
  const stripePriceIdPro = process.env.STRIPE_PRICE_ID_PRO;

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.user_id ?? session.client_reference_id;

        if (userId && typeof session.subscription === 'string') {
          const subscription = await stripe.subscriptions.retrieve(session.subscription);
          const planType = derivePlanType(
            subscription,
            session.metadata?.plan ?? null,
            stripePriceIdPro
          );
          const period = getSubscriptionPeriod(subscription);

          await upsertSubscriptionSnapshot({
            supabase,
            userId,
            planType,
            status: toStoredSubscriptionStatus(subscription.status),
            currentPeriodStart: period.currentPeriodStart,
            currentPeriodEnd: period.currentPeriodEnd,
            stripeSubscriptionId: subscription.id,
            stripeCustomerId:
              typeof subscription.customer === 'string'
                ? subscription.customer
                : subscription.customer?.id,
            cancelAtPeriodEnd: subscription.cancel_at_period_end,
          });
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.user_id;

        if (userId) {
          const planType = derivePlanType(
            subscription,
            subscription.metadata?.plan ?? null,
            stripePriceIdPro
          );
          const period = getSubscriptionPeriod(subscription);

          await upsertSubscriptionSnapshot({
            supabase,
            userId,
            planType,
            status: toStoredSubscriptionStatus(subscription.status),
            currentPeriodStart: period.currentPeriodStart,
            currentPeriodEnd: period.currentPeriodEnd,
            stripeSubscriptionId: subscription.id,
            stripeCustomerId:
              typeof subscription.customer === 'string'
                ? subscription.customer
                : subscription.customer?.id,
            cancelAtPeriodEnd: subscription.cancel_at_period_end,
          });
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.user_id;

        if (userId) {
          const freePlan = await getPlanRow(supabase, 'free');
          const now = new Date();
          const nextMonthStart = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
          );

          const { error } = await supabase
            .from('subscriptions')
            .update({
              plan_uuid: freePlan.id,
              plan_type: freePlan.plan_type,
              plan_amount: freePlan.plan_amount,
              status: 'active',
              current_period_start: now.toISOString(),
              current_period_end: nextMonthStart.toISOString(),
              stripe_subscription_id: null,
              cancel_at_period_end: false,
            })
            .eq('user_id', userId);

          if (error) {
            throw new Error(`Subscription sync failed: ${error.message}`);
          }
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const stripeSubscriptionId = getInvoiceSubscriptionId(invoice);
        const stripeCustomerId = getInvoiceCustomerId(invoice);
        const localSubscription = await getLocalSubscriptionByStripeIds({
          supabase,
          stripeSubscriptionId,
          stripeCustomerId,
        });

        if (localSubscription) {
          // Only overwrite the Stripe ids when the invoice carries them, so
          // the stored subscription id (needed to cancel) is never cleared.
          const periodEnd = toIsoFromUnix(invoice.lines.data[0]?.period?.end);
          const { error } = await supabase
            .from('subscriptions')
            .update({
              status: 'past_due',
              ...(stripeSubscriptionId ? { stripe_subscription_id: stripeSubscriptionId } : {}),
              ...(stripeCustomerId ? { stripe_customer_id: stripeCustomerId } : {}),
              ...(periodEnd ? { current_period_end: periodEnd } : {}),
            })
            .eq('user_id', localSubscription.user_id);

          if (error) {
            throw new Error(`Failed payment sync failed: ${error.message}`);
          }
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error('Stripe webhook sync failed:', error);

    return NextResponse.json(
      {
        error: 'Webhook Processing Error',
        message: error instanceof Error ? error.message : 'Stripe webhook processing failed.',
      },
      { status: 500 }
    );
  }
}

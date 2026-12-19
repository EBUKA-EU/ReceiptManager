import type Stripe from 'stripe';
import type { SubscriptionStatus } from '@/lib/supabase/types';

/**
 * Maps every Stripe subscription status onto the statuses the subscriptions
 * table accepts (its CHECK constraint allows only these five). Statuses with
 * no direct match map to one that grants the same access: only 'active' and
 * 'trialing' give paid features.
 */
export function toStoredSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'active':
    case 'trialing':
    case 'past_due':
    case 'canceled':
    case 'incomplete':
      return status;
    // Payment retries are exhausted, or billing is paused: no paid access.
    case 'unpaid':
    case 'paused':
      return 'past_due';
    // The first payment never completed and the subscription has ended.
    case 'incomplete_expired':
      return 'canceled';
    default:
      return 'incomplete';
  }
}

function idOf(value: string | { id: string } | null | undefined): string | undefined {
  if (!value) return undefined;
  return typeof value === 'string' ? value : value.id;
}

/**
 * The subscription an invoice belongs to. From API version 2025-08-27.basil
 * it is under invoice.parent.subscription_details; the old top-level
 * invoice.subscription field is read only as a fallback for older payloads.
 */
export function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | undefined {
  const fromParent = idOf(invoice.parent?.subscription_details?.subscription);
  if (fromParent) return fromParent;

  const legacy = (invoice as { subscription?: string | { id: string } | null }).subscription;
  return idOf(legacy);
}

export function getInvoiceCustomerId(invoice: Stripe.Invoice): string | undefined {
  return idOf(invoice.customer);
}

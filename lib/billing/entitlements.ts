export type BillingPlan = 'free' | 'pro' | 'enterprise';
type SubscriptionPlan = 'free' | 'pro' | 'enterprise';
type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete';

const PAID_STATUSES = new Set(['active', 'trialing']);
const PAID_PLANS = new Set<BillingPlan>(['pro', 'enterprise']);

const DEFAULT_FREE_MONTHLY_RECEIPT_LIMIT = 22;

export type UserEntitlements = {
  plan: BillingPlan;
  monthlyReceiptLimit: number | null;
  billingCycleStart: string;
  billingCycleEnd: string | null;
};

function normalizePlan(plan: unknown): BillingPlan {
  if (plan === 'enterprise') {
    return 'enterprise';
  }

  if (plan === 'pro') {
    return 'pro';
  }

  return 'free';
}

function isMissingSubscriptionsTable(bodyText: string) {
  return bodyText.includes('42P01');
}

function getDefaultMonthlyLimit(plan: BillingPlan) {
  if (plan === 'free') {
    return DEFAULT_FREE_MONTHLY_RECEIPT_LIMIT;
  }

  return null;
}

function normalizeMonthlyLimit(limit: unknown): number | null {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    return null;
  }

  if (limit < 0) {
    return null;
  }

  return Math.trunc(limit);
}

async function resolvePlanMonthlyReceiptLimit(
  plan: BillingPlan,
  supabaseUrl: string,
  serviceRoleKey: string
): Promise<number | null> {
  try {
    const endpoint = new URL('/rest/v1/plans', supabaseUrl);
    endpoint.searchParams.set('select', 'monthly_receipt_limit');
    endpoint.searchParams.set('plan_type', `eq.${plan}`);
    endpoint.searchParams.set('limit', '1');

    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return getDefaultMonthlyLimit(plan);
    }

    const rows = (await response.json()) as Array<{ monthly_receipt_limit?: unknown }>;
    const row = rows[0];

    if (!row) {
      return getDefaultMonthlyLimit(plan);
    }

    const normalized = normalizeMonthlyLimit(row.monthly_receipt_limit);

    if (normalized === null) {
      return getDefaultMonthlyLimit(plan);
    }

    return normalized;
  } catch {
    return getDefaultMonthlyLimit(plan);
  }
}

export function getCurrentBillingCycleStart(now: Date = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();
}

export function getCurrentBillingCycleWindow(now: Date = new Date()) {
  const billingCycleStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  ).toISOString();
  const billingCycleEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  ).toISOString();

  return {
    billingCycleStart,
    billingCycleEnd,
  };
}

function normalizeIsoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

function resolveBillingCycleWindow(start: unknown, end: unknown) {
  const fallbackWindow = getCurrentBillingCycleWindow();
  const normalizedStart = normalizeIsoTimestamp(start) ?? fallbackWindow.billingCycleStart;
  const normalizedEnd = normalizeIsoTimestamp(end);

  if (
    normalizedEnd &&
    Number.isFinite(Date.parse(normalizedEnd)) &&
    Date.parse(normalizedEnd) <= Date.parse(normalizedStart)
  ) {
    return {
      billingCycleStart: normalizedStart,
      billingCycleEnd: null,
    };
  }

  return {
    billingCycleStart: normalizedStart,
    billingCycleEnd: normalizedEnd,
  };
}

export function isReceiptLimitReached(
  receiptCount: number,
  monthlyReceiptLimit: number | null
): boolean {
  if (monthlyReceiptLimit === null) {
    return false;
  }

  return receiptCount >= monthlyReceiptLimit;
}

export async function resolveUserEntitlements(userId: string): Promise<UserEntitlements> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fallbackWindow = getCurrentBillingCycleWindow();

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      plan: 'free',
      monthlyReceiptLimit: getDefaultMonthlyLimit('free'),
      billingCycleStart: fallbackWindow.billingCycleStart,
      billingCycleEnd: fallbackWindow.billingCycleEnd,
    };
  }

  try {
    const endpoint = new URL('/rest/v1/subscriptions', supabaseUrl);
    endpoint.searchParams.set('select', 'plan_type,status,current_period_start,current_period_end');
    endpoint.searchParams.set('user_id', `eq.${userId}`);
    endpoint.searchParams.set('order', 'updated_at.desc');
    endpoint.searchParams.set('limit', '1');

    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      const bodyText = await response.text();

      if (response.status === 404 || isMissingSubscriptionsTable(bodyText)) {
        return {
          plan: 'free',
          monthlyReceiptLimit: getDefaultMonthlyLimit('free'),
          billingCycleStart: fallbackWindow.billingCycleStart,
          billingCycleEnd: fallbackWindow.billingCycleEnd,
        };
      }

      console.error('Failed to resolve billing plan:', response.status, bodyText);
      return {
        plan: 'free',
        monthlyReceiptLimit: getDefaultMonthlyLimit('free'),
        billingCycleStart: fallbackWindow.billingCycleStart,
        billingCycleEnd: fallbackWindow.billingCycleEnd,
      };
    }

    const rows = (await response.json()) as Array<{
      plan_type?: SubscriptionPlan;
      status?: SubscriptionStatus;
      current_period_start?: string | null;
      current_period_end?: string | null;
    }>;
    const currentSubscription = rows[0];

    if (!currentSubscription) {
      return {
        plan: 'free',
        monthlyReceiptLimit: await resolvePlanMonthlyReceiptLimit(
          'free',
          supabaseUrl,
          serviceRoleKey
        ),
        billingCycleStart: fallbackWindow.billingCycleStart,
        billingCycleEnd: fallbackWindow.billingCycleEnd,
      };
    }

    const subscriptionPlan = normalizePlan(currentSubscription.plan_type);
    const status = typeof currentSubscription.status === 'string' ? currentSubscription.status : '';
    const plan =
      PAID_PLANS.has(subscriptionPlan) && PAID_STATUSES.has(status)
        ? subscriptionPlan
        : ('free' as const);
    const monthlyReceiptLimit = await resolvePlanMonthlyReceiptLimit(
      plan,
      supabaseUrl,
      serviceRoleKey
    );

    let billingCycleWindow: { billingCycleStart: string; billingCycleEnd: string | null };

    if (plan === 'free') {
      // For free plans, derive a bounded calendar-month billing window to avoid
      // unbounded usage when current_period_end is null in the subscriptions table.
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      const nextMonthStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
      );

      billingCycleWindow = {
        billingCycleStart: monthStart.toISOString(),
        billingCycleEnd: nextMonthStart.toISOString(),
      };
    } else {
      billingCycleWindow = resolveBillingCycleWindow(
        currentSubscription.current_period_start,
        currentSubscription.current_period_end
      );
    }

    return {
      plan,
      monthlyReceiptLimit,
      billingCycleStart: billingCycleWindow.billingCycleStart,
      billingCycleEnd: billingCycleWindow.billingCycleEnd,
    };
  } catch (error) {
    console.error('Failed to resolve billing plan:', error);
    return {
      plan: 'free',
      monthlyReceiptLimit: getDefaultMonthlyLimit('free'),
      billingCycleStart: fallbackWindow.billingCycleStart,
      billingCycleEnd: fallbackWindow.billingCycleEnd,
    };
  }
}

export async function resolveUserBillingPlan(userId: string): Promise<BillingPlan> {
  const entitlements = await resolveUserEntitlements(userId);
  return entitlements.plan;
}

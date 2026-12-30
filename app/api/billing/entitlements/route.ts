import { type NextRequest, NextResponse } from 'next/server';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import { countUploadsThisPeriod } from '@/lib/billing/usage';

export async function GET(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Unauthorized',
        message: 'You must be logged in to view entitlements.',
      },
      { status: 401 }
    );
  }

  try {
    const entitlements = await resolveUserEntitlements(user.id);
    const { count: usage, error: countError } = await countUploadsThisPeriod(
      supabase,
      user.id,
      entitlements
    );

    if (countError) {
      console.error('Failed to count uploads:', countError);
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Read Error',
          message: 'Could not load your plan usage. Please try again.',
        },
        { status: 500 }
      );
    }

    const limit = entitlements.monthlyReceiptLimit;
    const isLimited = limit !== null;
    const isLimitReached = isReceiptLimitReached(usage, limit);
    const remainingThisPeriod = isLimited ? Math.max(limit - usage, 0) : null;

    return jsonWithAuthCookies(response, {
      plan: entitlements.plan,
      monthlyReceiptLimit: limit,
      usedThisPeriod: usage,
      remainingThisPeriod,
      usedThisMonth: usage,
      remainingThisMonth: remainingThisPeriod,
      isLimited,
      isLimitReached,
      billingCycleStart: entitlements.billingCycleStart,
      billingCycleEnd: entitlements.billingCycleEnd,
    });
  } catch (error) {
    console.error('Failed to read entitlements:', error);

    return jsonWithAuthCookies(
      response,
      {
        error: 'Internal Server Error',
        message: 'Failed to read entitlements.',
      },
      { status: 500 }
    );
  }
}

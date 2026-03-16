import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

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

function jsonWithAuthCookies(
  authResponse: NextResponse,
  body: unknown,
  init?: { status?: number }
) {
  const jsonResponse = NextResponse.json(body, init);

  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      jsonResponse.headers.append(key, value);
    }
  });

  return jsonResponse;
}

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
    let usageQuery = supabase
      .from('receipts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', entitlements.billingCycleStart);

    if (entitlements.billingCycleEnd) {
      usageQuery = usageQuery.lt('created_at', entitlements.billingCycleEnd);
    }

    const { count: usedThisPeriod, error: countError } = await usageQuery;

    if (countError) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Read Error',
          message: countError.message,
        },
        { status: 500 }
      );
    }

    const usage = usedThisPeriod ?? 0;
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

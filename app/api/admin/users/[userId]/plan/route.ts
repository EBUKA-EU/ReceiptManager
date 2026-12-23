import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole } from '@/lib/supabase/roles';
import type { Database } from '@/lib/supabase/types';

type RouteContext = { params: Promise<{ userId: string }> };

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

/**
 * POST /api/admin/users/[userId]/plan — owner only.
 * Body: { action: 'grant' | 'revoke' }
 *
 * Gives a user Pro without Stripe (for testers and demos), or takes it back.
 * A granted plan has no Stripe subscription ID; users who pay through Stripe
 * are refused here, so this can never clash with real billing.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(
      response,
      { error: 'Unauthorized', message: 'Authentication required.' },
      { status: 401 }
    );
  }

  const actorRole = await resolveUserRole(supabase, user);
  if (actorRole !== 'owner') {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Only owners can change plans.' },
      { status: 403 }
    );
  }

  const { userId } = await context.params;

  let action: unknown;
  try {
    action = ((await request.json()) as { action?: unknown }).action;
  } catch {
    action = undefined;
  }

  if (action !== 'grant' && action !== 'revoke') {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'action must be "grant" or "revoke".' },
      { status: 400 }
    );
  }

  const db = createServiceRoleClient();

  const [{ data: subscription, error: subscriptionError }, { data: plans, error: plansError }] =
    await Promise.all([
      db
        .from('subscriptions')
        .select('plan_type, status, stripe_subscription_id')
        .eq('user_id', userId)
        .maybeSingle(),
      db.from('plans').select('id, plan_type').in('plan_type', ['free', 'pro']),
    ]);

  if (subscriptionError || plansError) {
    console.error('Plan change lookup failed:', subscriptionError ?? plansError);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not load the user’s plan.' },
      { status: 500 }
    );
  }

  if (subscription?.stripe_subscription_id) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Conflict',
        message: 'This user pays through Stripe. Manage their plan in Stripe instead.',
      },
      { status: 409 }
    );
  }

  const hasPro =
    subscription?.plan_type === 'pro' &&
    (subscription.status === 'active' || subscription.status === 'trialing');

  if (action === 'grant' ? hasPro : !hasPro) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Conflict',
        message: action === 'grant' ? 'This user already has Pro.' : 'This user does not have Pro.',
      },
      { status: 409 }
    );
  }

  const targetPlan = (plans ?? []).find(
    (plan) => plan.plan_type === (action === 'grant' ? 'pro' : 'free')
  );
  if (!targetPlan) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'The plans table is missing a plan.' },
      { status: 500 }
    );
  }

  const { error: writeError } = await db.from('subscriptions').upsert(
    {
      user_id: userId,
      plan_uuid: targetPlan.id,
      status: 'active',
      current_period_start: new Date().toISOString(),
      current_period_end: null,
      cancel_at_period_end: false,
      stripe_subscription_id: null,
    },
    { onConflict: 'user_id' }
  );

  if (writeError) {
    console.error('Plan change failed:', writeError);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not change the plan.' },
      { status: 500 }
    );
  }

  const [{ data: actorProfile }, { data: targetProfile }] = await Promise.all([
    db.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    db.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
  ]);
  const actorName = actorProfile?.full_name?.trim() || 'Unknown owner';
  const targetName = targetProfile?.full_name?.trim() || 'Unnamed user';

  await db.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_role: actorRole,
    actor_name: actorName,
    action: action === 'grant' ? 'plan.grant_pro' : 'plan.revoke_pro',
    target_type: 'user',
    target_id: userId,
    target_name: targetName,
    reason:
      action === 'grant'
        ? `Granted Pro to ${targetName} without Stripe`
        : `Removed granted Pro from ${targetName}`,
  });

  return jsonWithAuthCookies(response, {
    message: action === 'grant' ? 'Pro granted.' : 'Pro removed.',
    plan: action === 'grant' ? 'pro' : 'free',
  });
}

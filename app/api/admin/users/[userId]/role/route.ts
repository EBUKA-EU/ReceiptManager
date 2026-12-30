import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { highestRole, resolveUserRole } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { AppRole, Database } from '@/lib/supabase/types';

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

// POST /api/admin/users/[userId]/role — owner-only: assign or revoke admin role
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

  // Only owner can assign/revoke admin roles
  if (actorRole !== 'owner') {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Only owners can manage admin roles.' },
      { status: 403 }
    );
  }

  const { userId } = await context.params;

  const body = (await readJsonObject(request)) ?? {};
  const action = body.action; // 'grant' or 'revoke'
  const targetRole = body.role as AppRole | undefined;

  if (action !== 'grant' && action !== 'revoke') {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'action must be "grant" or "revoke".' },
      { status: 400 }
    );
  }

  if (targetRole !== 'admin') {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Bad Request',
        message: 'Only the "admin" role can be granted/revoked via this endpoint.',
      },
      { status: 400 }
    );
  }

  // Cannot change own role
  if (userId === user.id) {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Cannot change your own role.' },
      { status: 403 }
    );
  }

  const serviceClient = createServiceRoleClient();

  // An owner already has every admin permission. Granting or revoking admin on
  // an owner used to overwrite their profiles.role with admin/user and so
  // demote them, so refuse it.
  const { data: targetRoleRows, error: targetRolesError } = await serviceClient
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  if (targetRolesError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: targetRolesError.message },
      { status: 500 }
    );
  }

  if (highestRole((targetRoleRows ?? []).map((row) => row.role)) === 'owner') {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Forbidden',
        message: 'Owners already have full access; their admin role cannot be changed.',
      },
      { status: 403 }
    );
  }

  // Resolve actor and target names for audit logging
  const [{ data: actorProfile }, { data: targetProfileData }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
  ]);
  const actorName = actorProfile?.full_name?.trim() || 'Unknown owner';
  const targetName = targetProfileData?.full_name?.trim() || 'Unnamed user';

  if (action === 'grant') {
    // Insert admin role into user_roles
    const { error: insertError } = await serviceClient
      .from('user_roles')
      .insert({ user_id: userId, role: 'admin' });

    if (insertError) {
      if (insertError.code === '23505') {
        return jsonWithAuthCookies(
          response,
          { error: 'Conflict', message: 'User already has admin role.' },
          { status: 409 }
        );
      }
      return jsonWithAuthCookies(
        response,
        { error: 'Database Error', message: insertError.message },
        { status: 500 }
      );
    }

    // Mirror to profiles.role
    await serviceClient.from('profiles').update({ role: 'admin' }).eq('id', userId);

    // Audit log
    await serviceClient.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_role: actorRole,
      actor_name: actorName,
      action: 'role.grant_admin',
      target_type: 'user',
      target_id: userId,
      target_name: targetName,
      reason: `Granted admin role to ${targetName}`,
    });
  } else {
    // Remove admin role from user_roles
    const { error: deleteError } = await serviceClient
      .from('user_roles')
      .delete()
      .eq('user_id', userId)
      .eq('role', 'admin');

    if (deleteError) {
      return jsonWithAuthCookies(
        response,
        { error: 'Database Error', message: deleteError.message },
        { status: 500 }
      );
    }

    // Mirror to profiles.role
    await serviceClient.from('profiles').update({ role: 'user' }).eq('id', userId);

    // Audit log
    await serviceClient.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_role: actorRole,
      actor_name: actorName,
      action: 'role.revoke_admin',
      target_type: 'user',
      target_id: userId,
      target_name: targetName,
      reason: `Revoked admin role from ${targetName}`,
    });
  }

  return jsonWithAuthCookies(response, {
    message: `Admin role ${action === 'grant' ? 'granted' : 'revoked'} successfully.`,
  });
}

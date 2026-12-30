import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { sanitizeProfileName } from '@/lib/security/sanitize';
import { createServiceRoleClient } from '@/lib/supabase/admin';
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

// PATCH /api/admin/users/[userId] — admin updates a non-admin user profile
export async function PATCH(request: NextRequest, context: RouteContext) {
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

  if (!isAdminOrOwner(actorRole)) {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Admin access required.' },
      { status: 403 }
    );
  }

  const { userId } = await context.params;

  // Look up target user to enforce non-admin restriction
  const { data: targetProfile, error: targetError } = await supabase
    .from('profiles')
    .select('id, role, full_name')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: targetError.message },
      { status: 500 }
    );
  }

  if (!targetProfile) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'User not found.' },
      { status: 404 }
    );
  }

  // Admin cannot modify admin/owner profiles
  if (actorRole === 'admin' && (targetProfile.role === 'admin' || targetProfile.role === 'owner')) {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Admins cannot modify other admin or owner profiles.' },
      { status: 403 }
    );
  }

  const body = (await readJsonObject(request)) ?? {};
  const updates: { full_name?: string } = {};

  if (typeof body.full_name === 'string') {
    // Use shared profile-name sanitizer so admin edits follow the same storage rules everywhere.
    const trimmed = sanitizeProfileName(body.full_name);
    if (!trimmed) {
      return jsonWithAuthCookies(
        response,
        { error: 'Bad Request', message: 'full_name cannot be empty.' },
        { status: 400 }
      );
    }
    updates.full_name = trimmed;
  }

  if (Object.keys(updates).length === 0) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'No valid fields provided.' },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('id, full_name, role, updated_at')
    .single();

  if (updateError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: updateError.message },
      { status: 500 }
    );
  }

  // Resolve actor name for audit logging
  const { data: actorProfile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle();
  const actorName = actorProfile?.full_name?.trim() || 'Unknown admin';
  const targetName = targetProfile.full_name?.trim() || 'Unnamed user';

  // Sync full_name to auth.users metadata so both tables stay consistent.
  const serviceClient = createServiceRoleClient();
  if (updates.full_name) {
    await serviceClient.auth.admin.updateUserById(userId, {
      user_metadata: { full_name: updates.full_name },
    });
  }

  // Write audit log
  await serviceClient.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_role: actorRole,
    actor_name: actorName,
    action: 'profile.update',
    target_type: 'profile',
    target_id: userId,
    target_name: targetName,
    reason: `Updated profile: ${Object.keys(updates).join(', ')}`,
    metadata: updates,
  });

  return jsonWithAuthCookies(response, { data: updated, message: 'Profile updated.' });
}

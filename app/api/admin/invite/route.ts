import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { User } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

/**
 * Creates a Supabase client scoped to the current request/response pair.
 * Uses the anon key so RLS policies apply — elevated operations use serviceClient.
 */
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

/**
 * Builds a JSON response while forwarding any Set-Cookie headers that were
 * written to `authResponse` during session refresh, so the client's session
 * stays up-to-date even after a mutation route.
 */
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

// Basic email format check — definitive validation is handled by Supabase Auth.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Generates a cryptographically random temporary password.
 * Uses a human-readable charset (no ambiguous chars like 0/O, 1/l/I)
 * so it is easy to transcribe if the owner shares it verbally.
 */
function generateTemporaryPassword(length = 14) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);
  return Array.from(randomBytes, (b) => charset[b % charset.length]).join('');
}

// POST /api/admin/invite — owner-only: send email invitation and assign admin role
export async function POST(request: NextRequest) {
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
      { error: 'Forbidden', message: 'Only owners can invite new admins.' },
      { status: 403 }
    );
  }

  const body = (await request.json()) as { full_name?: string; email?: string };
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!fullName || fullName.length < 2) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'Full name must be at least 2 characters.' },
      { status: 400 }
    );
  }

  if (!email || !emailPattern.test(email)) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'A valid email address is required.' },
      { status: 400 }
    );
  }

  // Service-role client bypasses RLS — only used for admin Auth API calls
  // and writes that regular users cannot perform.
  const serviceClient = createServiceRoleClient();

  // Check if user with this email already exists before attempting to create
  // one — Supabase does not return a useful error for duplicate invite emails.
  const { data: listData, error: listError } = await serviceClient.auth.admin.listUsers();

  if (listError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Server Error', message: 'Failed to check existing users.' },
      { status: 500 }
    );
  }

  const existingUser = (listData.users as User[]).find((u) => u.email?.toLowerCase() === email);

  if (existingUser) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Conflict',
        message: 'A user with this email already exists. Use role management to promote them.',
      },
      { status: 409 }
    );
  }

  const temporaryPassword = generateTemporaryPassword();

  const origin = request.headers.get('origin') || request.nextUrl.origin;
  const loginUrl = `${origin}/login?email=${encodeURIComponent(email)}&invited=1`;

  // inviteUserByEmail triggers Supabase's built-in invite email to the admin.
  const { data: inviteData, error: inviteError } = await serviceClient.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo: loginUrl,
      data: { full_name: fullName },
    }
  );

  if (inviteError || !inviteData.user) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Server Error',
        message: inviteError?.message ?? 'Failed to send invitation email.',
      },
      { status: 500 }
    );
  }

  const newUserId = inviteData.user.id;

  // Immediately confirm the email and set the temporary password so the admin
  // can log in right away without needing to click the invite link first.
  const { error: updateError } = await serviceClient.auth.admin.updateUserById(newUserId, {
    email_confirm: true,
    password: temporaryPassword,
    app_metadata: { role: 'admin' },
  });

  if (updateError) {
    // Account was created but not fully configured — clean up to avoid a broken state.
    await serviceClient.auth.admin.deleteUser(newUserId);
    return jsonWithAuthCookies(
      response,
      { error: 'Server Error', message: 'Failed to configure the new admin account.' },
      { status: 500 }
    );
  }

  // Grant admin role in the application RBAC table and mirror it to profiles.
  // The DB trigger already created the profiles row on user creation, so we
  // upsert to avoid a conflict while also setting the role correctly.
  await serviceClient.from('user_roles').insert({ user_id: newUserId, role: 'admin' });
  await serviceClient
    .from('profiles')
    .upsert({ id: newUserId, full_name: fullName, role: 'admin' }, { onConflict: 'id' });

  // Resolve actor name for audit logging
  const { data: actorProfile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle();
  const actorName = actorProfile?.full_name?.trim() || 'Unknown owner';

  // Write audit log
  await serviceClient.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_role: actorRole,
    actor_name: actorName,
    action: 'admin.invite',
    target_type: 'user',
    target_id: newUserId,
    target_name: fullName,
    reason: `Invited ${fullName} (${email}) as admin with a temporary password`,
  });

  return jsonWithAuthCookies(response, {
    message: `Admin account created for ${email}. Share the temporary password below with them so they can log in.`,
    temporaryPassword,
  });
}

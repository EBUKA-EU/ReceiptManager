// GET /api/admin/contact-messages/[id] — fetch a single contact message (admin/owner only)
// PATCH /api/admin/contact-messages/[id] — update status (admin/owner only)

import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

type RouteContext = { params: Promise<{ id: string }> };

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

// GET /api/admin/contact-messages/[id]
export async function GET(request: NextRequest, context: RouteContext) {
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

  const { id } = await context.params;

  const { data: message, error } = await supabase
    .from('contact_messages')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: error.message },
      { status: 500 }
    );
  }

  if (!message) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'Contact message not found.' },
      { status: 404 }
    );
  }

  return jsonWithAuthCookies(response, { data: message });
}

// PATCH /api/admin/contact-messages/[id]
// Allowed body: { status: 'resolved' | 'new' }
// Uses the service role client to bypass RLS — there is only a SELECT policy for admins
// on contact_messages; no UPDATE policy exists.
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

  const { id } = await context.params;

  const body = (await request.json()) as { status?: string };

  if (body.status !== 'resolved' && body.status !== 'new') {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'status must be "resolved" or "new".' },
      { status: 400 }
    );
  }

  // Use service role to bypass RLS for the UPDATE.
  const adminClient = createServiceRoleClient();

  // Fetch actor name and the current message (for audit target info) in parallel.
  const [{ data: actorProfile }, { data: targetMessage }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    adminClient.from('contact_messages').select('id, email, name').eq('id', id).maybeSingle(),
  ]);

  if (!targetMessage) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'Contact message not found.' },
      { status: 404 }
    );
  }

  const { data: updated, error } = await adminClient
    .from('contact_messages')
    .update({ status: body.status })
    .eq('id', id)
    .select('id, status')
    .maybeSingle();

  if (error) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: error.message },
      { status: 500 }
    );
  }

  if (!updated) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'Contact message not found.' },
      { status: 404 }
    );
  }

  // Audit log — keep admin status changes traceable.
  const actorName = actorProfile?.full_name?.trim() || 'Unknown admin';
  await adminClient.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_role: actorRole,
    actor_name: actorName,
    action: 'contact_message.update_status',
    target_type: 'contact_message',
    target_id: id,
    target_name: `${targetMessage.name} <${targetMessage.email}>`,
    reason: `Status changed to "${body.status}"`,
  });

  return jsonWithAuthCookies(response, { data: updated });
}

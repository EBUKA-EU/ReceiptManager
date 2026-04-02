// GET  /api/admin/contact-messages/[id] — fetch a single contact message (admin/owner only)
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

  const serviceClient = createServiceRoleClient();

  const { data: message, error } = await serviceClient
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

  // Mark as read on first view
  if (!message.read_at) {
    const { data: updatedMessage, error: updateError } = await serviceClient
      .from('contact_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .is('read_at', null)
      .select('*')
      .maybeSingle();

    if (updateError) {
      return jsonWithAuthCookies(
        response,
        { error: 'Database Error', message: updateError.message },
        { status: 500 }
      );
    }

    // Prefer the updated row from the database, but fall back to the original
    // message with a locally set read_at timestamp if none was returned.
    const nowIso = new Date().toISOString();
    const effectiveMessage =
      updatedMessage ?? { ...message, read_at: message.read_at ?? nowIso };

    return jsonWithAuthCookies(response, { data: effectiveMessage });
  }

  return jsonWithAuthCookies(response, { data: message });
}

// PATCH /api/admin/contact-messages/[id]
// Allowed body: { status: 'resolved' | 'new' }
// Uses the service role client to bypass RLS for the UPDATE operation.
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

  let body: { status?: string };
  try {
    body = (await request.json()) as { status?: string };
  } catch {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'Invalid JSON body.' },
      { status: 400 }
    );
  }

  if (!body.status || !['new', 'resolved'].includes(body.status)) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'status must be "new" or "resolved".' },
      { status: 400 }
    );
  }

  const serviceClient = createServiceRoleClient();

  const { data: updated, error } = await serviceClient
    .from('contact_messages')
    .update({ status: body.status as 'new' | 'resolved' })
    .eq('id', id)
    .select()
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

  return jsonWithAuthCookies(response, { data: updated });
}

// GET  /api/admin/contact-messages/[id] — fetch a single contact message (admin/owner only)
// PATCH /api/admin/contact-messages/[id] — update status (admin/owner only)

import { type NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';

type RouteContext = { params: Promise<{ id: string }> };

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
    console.error('Failed to load contact message:', error);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not load this message. Please try again.' },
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
      console.error('Failed to mark contact message as read:', updateError);
      return jsonWithAuthCookies(
        response,
        { error: 'Database Error', message: 'Could not load this message. Please try again.' },
        { status: 500 }
      );
    }

    // Prefer the updated row from the database, but fall back to the original
    // message with a locally set read_at timestamp if none was returned.
    const nowIso = new Date().toISOString();
    const effectiveMessage = updatedMessage ?? { ...message, read_at: message.read_at ?? nowIso };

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

  const body = await readJsonObject(request);
  if (!body) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'Invalid JSON body.' },
      { status: 400 }
    );
  }

  const { status } = body;
  if (status !== 'new' && status !== 'resolved') {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'status must be "new" or "resolved".' },
      { status: 400 }
    );
  }

  const serviceClient = createServiceRoleClient();

  const { data: updated, error } = await serviceClient
    .from('contact_messages')
    .update({ status })
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    console.error('Failed to update contact message:', error);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not update this message. Please try again.' },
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

// GET /api/admin/contact-messages — list contact messages with pagination (admin/owner only)

import { type NextRequest, NextResponse } from 'next/server';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';

const PAGE_SIZE = 20;

export async function GET(request: NextRequest) {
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

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  // Use service role client to bypass RLS for the data query.
  // Admin access has already been verified above.
  const serviceClient = createServiceRoleClient();

  const [{ data: messages, count, error }, { count: unreadCount, error: unreadError }] =
    await Promise.all([
      serviceClient
        .from('contact_messages')
        .select('id, name, email, message, status, read_at, created_at', {
          count: 'exact',
        })
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1),
      serviceClient
        .from('contact_messages')
        .select('*', { count: 'exact', head: true })
        .is('read_at', null),
    ]);

  if (error || unreadError) {
    console.error('Failed to list contact messages:', error ?? unreadError);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not load the messages. Please try again.' },
      { status: 500 }
    );
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return jsonWithAuthCookies(response, {
    data: messages ?? [],
    pagination: {
      page,
      pageSize: PAGE_SIZE,
      totalCount,
      totalPages,
      unreadCount: unreadCount ?? 0,
    },
  });
}

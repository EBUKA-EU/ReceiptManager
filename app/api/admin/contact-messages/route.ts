// GET /api/admin/contact-messages — list contact messages with pagination (admin/owner only)

import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

const PAGE_SIZE = 20;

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
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: (error ?? unreadError)!.message },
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

import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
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

// GET /api/admin/receipts — list all receipts (including soft-deleted) for moderation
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

  const role = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(role)) {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Admin access required.' },
      { status: 403 }
    );
  }

  // Support filtering by status via query param: ?status=active|deleted|all (default: all)
  const url = new URL(request.url);
  const status = url.searchParams.get('status') ?? 'all';

  let query = supabase
    .from('receipts')
    .select(
      'id, user_id, merchant_name, amount, currency, category, purchased_at, created_at, deleted_at, deleted_by, delete_reason'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (status === 'active') {
    query = query.is('deleted_at', null);
  } else if (status === 'deleted') {
    query = query.not('deleted_at', 'is', null);
  }

  const { data: receipts, error } = await query;

  if (error) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: error.message },
      { status: 500 }
    );
  }

  // Look up owner names for display
  const ownerIds = [...new Set((receipts ?? []).map((r) => r.user_id))];
  const { data: owners } = ownerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', ownerIds)
    : { data: [] };

  const ownerNameById = Object.fromEntries(
    (owners ?? []).map((p) => [p.id, p.full_name?.trim() || 'Unnamed user'])
  );

  return jsonWithAuthCookies(response, {
    data: (receipts ?? []).map((r) => ({
      ...r,
      owner_name: ownerNameById[r.user_id] ?? 'Unknown',
    })),
  });
}

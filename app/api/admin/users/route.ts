import { type NextRequest, NextResponse } from 'next/server';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';

// GET /api/admin/users — list users visible to this admin/owner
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

  // Admin sees non-admin users; owner sees all
  let query = supabase
    .from('profiles')
    .select('id, full_name, role, created_at, updated_at')
    .order('created_at', { ascending: false });

  if (role === 'admin') {
    query = query.not('role', 'in', '("admin","owner")');
  }

  const { data: users, error } = await query;

  if (error) {
    console.error('Failed to list users:', error);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not load the users. Please try again.' },
      { status: 500 }
    );
  }

  return jsonWithAuthCookies(response, { data: users ?? [] });
}

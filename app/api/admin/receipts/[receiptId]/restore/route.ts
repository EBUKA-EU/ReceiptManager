import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

type RouteContext = { params: Promise<{ receiptId: string }> };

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

// POST /api/admin/receipts/[receiptId]/restore — admin restores a soft-deleted receipt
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

  if (!isAdminOrOwner(actorRole)) {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Admin access required.' },
      { status: 403 }
    );
  }

  const { receiptId } = await context.params;

  // Verify receipt exists and is currently soft-deleted
  const { data: receipt, error: fetchError } = await supabase
    .from('receipts')
    .select('id, user_id, deleted_at, merchant_name')
    .eq('id', receiptId)
    .maybeSingle();

  if (fetchError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: fetchError.message },
      { status: 500 }
    );
  }

  if (!receipt) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'Receipt not found.' },
      { status: 404 }
    );
  }

  if (!receipt.deleted_at) {
    return jsonWithAuthCookies(
      response,
      { error: 'Conflict', message: 'Receipt is not deleted.' },
      { status: 409 }
    );
  }

  // Clear soft-delete fields to restore the receipt
  const { error: updateError } = await supabase
    .from('receipts')
    .update({
      deleted_at: null,
      deleted_by: null,
      delete_reason: null,
    })
    .eq('id', receiptId);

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

  // Write audit log via service role
  const serviceClient = createServiceRoleClient();
  const { data: targetProfile } = await serviceClient
    .from('profiles')
    .select('full_name')
    .eq('id', receipt.user_id)
    .maybeSingle();
  await serviceClient.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_role: actorRole,
    actor_name: actorName,
    action: 'receipt.restore',
    target_type: 'user',
    target_id: receipt.user_id,
    target_name: targetProfile?.full_name?.trim() || 'Unnamed user',
    reason: `Restored soft-deleted receipt from ${receipt.merchant_name}`,
  });

  return jsonWithAuthCookies(response, { message: 'Receipt restored successfully.' });
}

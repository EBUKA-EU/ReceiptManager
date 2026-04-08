import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole } from '@/lib/supabase/roles';
import { sanitizeStoredText, sanitizeStoredOptionalText } from '@/lib/security/sanitize';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

type RouteContext = { params: Promise<{ memberId: string }> };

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

// PATCH /api/admin/team-members/[memberId] — update a team member (owner only)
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

  const role = await resolveUserRole(supabase, user);

  if (role !== 'owner') {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Owner access required.' },
      { status: 403 }
    );
  }

  const { memberId } = await context.params;

  // Verify the team member exists
  const { data: existing, error: lookupError } = await supabase
    .from('team_members')
    .select('id')
    .eq('id', memberId)
    .maybeSingle();

  if (lookupError) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: lookupError.message },
      { status: 500 }
    );
  }

  if (!existing) {
    return jsonWithAuthCookies(
      response,
      { error: 'Not Found', message: 'Team member not found.' },
      { status: 404 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'Invalid JSON body.' },
      { status: 400 }
    );
  }

  const parsed = body as Record<string, unknown>;

  // Build the update payload — only include provided fields
  const updates: Record<string, unknown> = {};

  if ('display_name' in parsed) {
    const display_name = sanitizeStoredText(parsed.display_name, { maxLength: 100 });
    if (!display_name) {
      return jsonWithAuthCookies(
        response,
        { error: 'Validation Error', message: 'display_name cannot be empty.' },
        { status: 400 }
      );
    }
    updates.display_name = display_name;
  }

  if ('title' in parsed) {
    const title = sanitizeStoredText(parsed.title, { maxLength: 100 });
    if (!title) {
      return jsonWithAuthCookies(
        response,
        { error: 'Validation Error', message: 'title cannot be empty.' },
        { status: 400 }
      );
    }
    updates.title = title;
  }

  if ('bio' in parsed) {
    updates.bio = sanitizeStoredOptionalText(parsed.bio, {
      maxLength: 500,
      preserveNewlines: true,
    });
  }

  if ('avatar_url' in parsed) {
    updates.avatar_url = sanitizeStoredOptionalText(parsed.avatar_url, { maxLength: 500 });
  }

  if ('display_order' in parsed) {
    updates.display_order =
      typeof parsed.display_order === 'number' ? Math.max(0, Math.floor(parsed.display_order)) : 0;
  }

  if ('is_active' in parsed) {
    updates.is_active = Boolean(parsed.is_active);
  }

  if (Object.keys(updates).length === 0) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'No valid fields to update.' },
      { status: 400 }
    );
  }

  const serviceClient = createServiceRoleClient();
  const { data: member, error } = await serviceClient
    .from('team_members')
    .update(updates)
    .eq('id', memberId)
    .select()
    .single();

  if (error) {
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: error.message },
      { status: 500 }
    );
  }

  return jsonWithAuthCookies(response, { data: member });
}

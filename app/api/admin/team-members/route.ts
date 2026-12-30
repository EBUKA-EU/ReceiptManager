import { type NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/read-json';
import { createAuthedClient, jsonWithAuthCookies } from '@/lib/api/route-auth';
import { resolveUserRole } from '@/lib/supabase/roles';
import { sanitizeStoredText, sanitizeStoredOptionalText } from '@/lib/security/sanitize';
import { createServiceRoleClient } from '@/lib/supabase/admin';

// GET /api/admin/team-members — list all team members (owner only)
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

  if (role !== 'owner') {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Owner access required.' },
      { status: 403 }
    );
  }

  const { data: members, error } = await supabase
    .from('team_members')
    .select('*')
    .order('display_order', { ascending: true });

  if (error) {
    console.error('Failed to list team members:', error);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not load the team members. Please try again.' },
      { status: 500 }
    );
  }

  return jsonWithAuthCookies(response, { data: members ?? [] });
}

// POST /api/admin/team-members — create a new team member (owner only)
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

  const role = await resolveUserRole(supabase, user);

  if (role !== 'owner') {
    return jsonWithAuthCookies(
      response,
      { error: 'Forbidden', message: 'Owner access required.' },
      { status: 403 }
    );
  }

  const parsed = await readJsonObject(request);
  if (!parsed) {
    return jsonWithAuthCookies(
      response,
      { error: 'Bad Request', message: 'Invalid JSON body.' },
      { status: 400 }
    );
  }

  const display_name = sanitizeStoredText(parsed.display_name, { maxLength: 100 });
  const title = sanitizeStoredText(parsed.title, { maxLength: 100 });
  const bio = sanitizeStoredOptionalText(parsed.bio, { maxLength: 500, preserveNewlines: true });
  const avatar_url = sanitizeStoredOptionalText(parsed.avatar_url, { maxLength: 500 });
  const display_order =
    typeof parsed.display_order === 'number' ? Math.max(0, Math.floor(parsed.display_order)) : 0;

  if (!display_name) {
    return jsonWithAuthCookies(
      response,
      { error: 'Validation Error', message: 'display_name is required.' },
      { status: 400 }
    );
  }

  if (!title) {
    return jsonWithAuthCookies(
      response,
      { error: 'Validation Error', message: 'title is required.' },
      { status: 400 }
    );
  }

  const serviceClient = createServiceRoleClient();
  const { data: member, error } = await serviceClient
    .from('team_members')
    .insert({
      display_name,
      title,
      bio,
      avatar_url,
      display_order,
    })
    .select()
    .single();

  if (error) {
    console.error('Failed to add team member:', error);
    return jsonWithAuthCookies(
      response,
      { error: 'Database Error', message: 'Could not add the team member. Please try again.' },
      { status: 500 }
    );
  }

  return jsonWithAuthCookies(response, { data: member }, { status: 201 });
}

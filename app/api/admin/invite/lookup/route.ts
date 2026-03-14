import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';

// GET /api/admin/invite/lookup?token=<token>
// Public endpoint — returns invitation details for display on the signup page.
// Only returns pending invitations. Does not expose internal IDs.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');

  if (!token || typeof token !== 'string' || token.length < 10) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'A valid invitation token is required.' },
      { status: 400 }
    );
  }

  const serviceClient = createServiceRoleClient();

  const { data: invitation, error } = await serviceClient
    .from('admin_invitations')
    .select('full_name, email, status')
    .eq('token', token)
    .eq('status', 'pending')
    .maybeSingle();

  if (error || !invitation) {
    return NextResponse.json(
      { error: 'Not Found', message: 'Invitation not found or has already been used.' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    full_name: invitation.full_name,
    email: invitation.email,
  });
}

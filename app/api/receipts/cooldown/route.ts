import { NextResponse } from 'next/server';
import { resolveUserEntitlements } from '@/lib/billing/entitlements';
import { getUploadCooldownRemainingMs } from '@/lib/security/rate-limit';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/**
 * Returns how long the signed-in user must wait before creating another
 * receipt. The upload form calls this when it opens, so the countdown carries
 * on correctly after the user leaves the page and comes back.
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'You must be logged in.' },
      { status: 401 }
    );
  }

  try {
    const { plan } = await resolveUserEntitlements(user.id);
    const { remainingMs, error } = await getUploadCooldownRemainingMs(supabase, user.id, plan);

    if (error) {
      console.error('Failed to read upload cooldown:', error);
      return NextResponse.json(
        { error: 'Database Read Error', message: 'Could not check your upload limit.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { retry_after_ms: remainingMs },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Failed to read upload cooldown:', error);
    return NextResponse.json(
      { error: 'Internal Server Error', message: 'Could not check your upload limit.' },
      { status: 500 }
    );
  }
}

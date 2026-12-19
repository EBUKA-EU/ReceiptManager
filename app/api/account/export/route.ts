import { NextResponse } from 'next/server';
import { buildReceiptsCsv } from '@/lib/exports/receipts-csv';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/**
 * GET /api/account/export — downloads all of the signed-in user's receipts
 * as a CSV file (Settings → Data Export). Available on every plan; the
 * formatted, date-ranged report at /api/receipts/export stays a Pro feature.
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'You must be logged in to export your data.' },
      { status: 401 }
    );
  }

  const { data: receipts, error } = await fetchAllRows((from, to) =>
    supabase
      .from('receipts')
      .select(
        'purchased_at, merchant_name, category, amount, currency, notes, validation_status, created_at'
      )
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('purchased_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
  );

  if (error) {
    console.error('Receipt CSV export failed:', error);
    return NextResponse.json(
      { error: 'Database Error', message: 'Could not export your receipts. Please try again.' },
      { status: 500 }
    );
  }

  const today = new Date().toISOString().slice(0, 10);

  return new NextResponse(buildReceiptsCsv(receipts), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="receipts-${today}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

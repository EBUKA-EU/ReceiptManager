import ExcelJS from 'exceljs';
import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { resolveUserEntitlements } from '@/lib/billing/entitlements';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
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

function isValidIsoDate(value: string): boolean {
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

/**
 * GET /api/receipts/export
 *
 * Downloads an XLSX file of the authenticated user's receipts within the
 * requested date range.  Only accessible to pro and enterprise plan users.
 *
 * Query params:
 *   startDate – ISO 8601 date string (inclusive lower bound on purchased_at)
 *   endDate   – ISO 8601 date string (inclusive upper bound on purchased_at)
 */
export async function GET(request: NextRequest) {
  // Bootstrap auth client so session cookies can be refreshed.
  const authResponse = NextResponse.next();
  const supabase = createAuthedClient(request, authResponse);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // --- Pro / enterprise gate ---
  const entitlements = await resolveUserEntitlements(user.id);

  if (entitlements.plan === 'free') {
    return NextResponse.json(
      { error: 'Receipt export is a pro feature. Please upgrade your plan.' },
      { status: 403 }
    );
  }

  // --- Validate query params ---
  const { searchParams } = new URL(request.url);
  const startDateParam = searchParams.get('startDate');
  const endDateParam = searchParams.get('endDate');

  if (!startDateParam || !endDateParam) {
    return NextResponse.json(
      { error: 'startDate and endDate query parameters are required (ISO 8601 format).' },
      { status: 400 }
    );
  }

  if (!isValidIsoDate(startDateParam) || !isValidIsoDate(endDateParam)) {
    return NextResponse.json(
      { error: 'startDate and endDate must be valid ISO 8601 date strings.' },
      { status: 400 }
    );
  }

  const startDate = new Date(startDateParam);
  const endDate = new Date(endDateParam);

  if (endDate < startDate) {
    return NextResponse.json({ error: 'endDate must be on or after startDate.' }, { status: 400 });
  }

  // Set endDate to end-of-day so the upper bound is inclusive for the full day.
  endDate.setUTCHours(23, 59, 59, 999);

  // --- Fetch user-owned receipts within date range ---
  const { data: receipts, error: dbError } = await supabase
    .from('receipts')
    .select('id, merchant_name, category, amount, currency, purchased_at')
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .gte('purchased_at', startDate.toISOString())
    .lte('purchased_at', endDate.toISOString())
    .order('purchased_at', { ascending: true });

  if (dbError) {
    console.error('Receipt export DB error:', dbError);
    return NextResponse.json({ error: 'Failed to retrieve receipts.' }, { status: 500 });
  }

  // --- Build XLSX workbook ---
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Receipt Manager';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Receipts');

  sheet.columns = [
    { header: 'Date', key: 'date', width: 18 },
    { header: 'Merchant', key: 'merchant', width: 30 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Amount', key: 'amount', width: 14 },
    { header: 'Currency', key: 'currency', width: 10 },
  ];

  // Style the header row.
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE0E0E0' },
  };
  headerRow.commit();

  let totalAmount = 0;

  for (const receipt of receipts ?? []) {
    sheet.addRow({
      date: new Date(receipt.purchased_at).toISOString().split('T')[0],
      merchant: receipt.merchant_name,
      category: receipt.category ?? '',
      amount: receipt.amount,
      currency: receipt.currency,
    });
    totalAmount += receipt.amount;
  }

  // Totals row.
  const totalsRow = sheet.addRow({
    date: '',
    merchant: 'TOTAL',
    category: '',
    amount: totalAmount,
    currency: '',
  });
  totalsRow.font = { bold: true };
  totalsRow.commit();

  // --- Stream the buffer as a downloadable response ---
  const buffer = await workbook.xlsx.writeBuffer();

  const safeStart = startDateParam.replace(/[^0-9-]/g, '').slice(0, 10);
  const safeEnd = endDateParam.replace(/[^0-9-]/g, '').slice(0, 10);
  const filename = `receipts-${safeStart}-to-${safeEnd}.xlsx`;

  return new NextResponse(buffer as ArrayBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

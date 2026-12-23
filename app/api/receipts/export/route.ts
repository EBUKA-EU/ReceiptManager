import ExcelJS from 'exceljs';
import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { resolveUserEntitlements } from '@/lib/billing/entitlements';
import { buildReceiptReportPdf } from '@/lib/exports/receipt-report-pdf';
import { describeCategoryFilter, parseCategoryFilter } from '@/lib/receipts/categories';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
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

/** Propagates any Supabase auth Set-Cookie headers into a JSON error response. */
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

/**
 * Validates that the value is a YYYY-MM-DD date string and parses it as UTC.
 * Returns a Date on success, or null if the format is invalid.
 */
function parseYMD(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

/**
 * GET /api/receipts/export
 *
 * Downloads an XLSX or PDF file of the authenticated user's receipts within the
 * requested date range, optionally limited to some categories. Only accessible
 * to pro and enterprise plan users.
 *
 * Query params:
 *   startDate - ISO 8601 date string (inclusive lower bound on purchased_at)
 *   endDate   - ISO 8601 date string (inclusive upper bound on purchased_at)
 *   format    - xlsx | pdf (defaults to xlsx)
 *   category  - optional, repeatable; only receipts in these categories
 */
export async function GET(request: NextRequest) {
  // Bootstrap auth client so session cookies can be refreshed.
  const authResponse = NextResponse.next();
  const supabase = createAuthedClient(request, authResponse);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(authResponse, { error: 'Unauthorized' }, { status: 401 });
  }

  // --- Pro / enterprise gate ---
  const entitlements = await resolveUserEntitlements(user.id);

  if (entitlements.plan === 'free') {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Receipt export is a pro feature. Please upgrade your plan.' },
      { status: 403 }
    );
  }

  // --- Validate query params ---
  const { searchParams } = new URL(request.url);
  const startDateParam = searchParams.get('startDate');
  const endDateParam = searchParams.get('endDate');
  const format = searchParams.get('format') === 'pdf' ? 'pdf' : 'xlsx';

  if (!startDateParam || !endDateParam) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'startDate and endDate query parameters are required (YYYY-MM-DD format).' },
      { status: 400 }
    );
  }

  const startDate = parseYMD(startDateParam);
  const endDate = parseYMD(endDateParam);

  if (!startDate || !endDate) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'startDate and endDate must be valid dates in YYYY-MM-DD format.' },
      { status: 400 }
    );
  }

  if (endDate < startDate) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'endDate must be on or after startDate.' },
      { status: 400 }
    );
  }

  const categories = parseCategoryFilter(searchParams.getAll('category'));

  if (!categories) {
    return jsonWithAuthCookies(
      authResponse,
      { error: 'category must be one of the receipt categories.' },
      { status: 400 }
    );
  }

  // Set endDate to end-of-day UTC so the upper bound is inclusive for the full day.
  endDate.setUTCHours(23, 59, 59, 999);

  // --- Fetch user-owned receipts within date range and chosen categories
  //     (all of them, past the API's 1000-row limit) ---
  const { data: receipts, error: dbError } = await fetchAllRows((from, to) => {
    let query = supabase
      .from('receipts')
      .select('id, merchant_name, category, amount, currency, purchased_at')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .gte('purchased_at', startDate.toISOString())
      .lte('purchased_at', endDate.toISOString());

    if (categories.length > 0) query = query.in('category', categories);

    return query
      .order('purchased_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
  });

  if (dbError) {
    console.error('Receipt export DB error:', dbError);
    return jsonWithAuthCookies(
      authResponse,
      { error: 'Failed to retrieve receipts.' },
      { status: 500 }
    );
  }

  const safeStart = startDateParam.replace(/[^0-9-]/g, '').slice(0, 10);
  const safeEnd = endDateParam.replace(/[^0-9-]/g, '').slice(0, 10);

  if (format === 'pdf') {
    const pdfBuffer = buildReceiptReportPdf({
      startDate: startDateParam,
      endDate: endDateParam,
      categories,
      receipts: receipts ?? [],
    });

    const pdfResponse = new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="receipts-${safeStart}-to-${safeEnd}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });

    authResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        pdfResponse.headers.append(key, value);
      }
    });

    return pdfResponse;
  }

  // --- Build XLSX workbook ---
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Receipt Manager';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Receipts');

  // Define column keys and widths without auto-generating a header row so we
  // can insert a descriptive heading above the column headers.
  sheet.columns = [
    { key: 'date', width: 18 },
    { key: 'merchant', width: 30 },
    { key: 'category', width: 20 },
    { key: 'amount', width: 14 },
    { key: 'currency', width: 10 },
  ];

  // --- Report heading ---
  const titleRow = sheet.addRow(['Receipt Expense Report']);
  titleRow.font = { bold: true, size: 16 };
  titleRow.getCell(1).alignment = { horizontal: 'center' };
  sheet.mergeCells('A1:E1');
  titleRow.commit();

  const subtitleRow = sheet.addRow([`Date Range: ${startDateParam} to ${endDateParam}`]);
  subtitleRow.font = { italic: true, size: 11 };
  subtitleRow.getCell(1).alignment = { horizontal: 'center' };
  sheet.mergeCells('A2:E2');
  subtitleRow.commit();

  const categoryRow = sheet.addRow([`Categories: ${describeCategoryFilter(categories)}`]);
  categoryRow.font = { italic: true, size: 11 };
  categoryRow.getCell(1).alignment = { horizontal: 'center' };
  sheet.mergeCells('A3:E3');
  categoryRow.commit();

  // Blank spacer between the heading and the column headers.
  sheet.addRow([]);

  // Column header row.
  const headerRow = sheet.addRow(['Date', 'Merchant', 'Category', 'Amount', 'Currency']);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE0E0E0' },
  };
  headerRow.commit();

  // Accumulate per-currency totals to avoid misleading cross-currency sums.
  const totalsByCurrency = new Map<string, number>();

  for (const receipt of receipts ?? []) {
    sheet.addRow({
      date: new Date(receipt.purchased_at).toISOString().split('T')[0],
      merchant: receipt.merchant_name,
      category: receipt.category ?? '',
      amount: receipt.amount,
      currency: receipt.currency,
    });
    totalsByCurrency.set(
      receipt.currency,
      (totalsByCurrency.get(receipt.currency) ?? 0) + receipt.amount
    );
  }

  // Add one totals row per currency so cross-currency sums are never mixed.
  for (const [currency, total] of totalsByCurrency) {
    const totalsRow = sheet.addRow({
      date: '',
      merchant: `TOTAL (${currency})`,
      category: '',
      amount: total,
      currency,
    });
    totalsRow.font = { bold: true };
    totalsRow.commit();
  }

  // --- Stream the buffer as a downloadable response ---
  const buffer = await workbook.xlsx.writeBuffer();
  // Convert to Uint8Array which is a valid BodyInit (ArrayBufferView).
  const uint8Array = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : (buffer as Buffer));

  const filename = `receipts-${safeStart}-to-${safeEnd}.xlsx`;

  const xlsxResponse = new NextResponse(uint8Array, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });

  // Propagate any Supabase auth session Set-Cookie headers onto the download response.
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      xlsxResponse.headers.append(key, value);
    }
  });

  return xlsxResponse;
}

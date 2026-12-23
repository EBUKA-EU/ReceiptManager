// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { buildReceiptReportPdf } from '@/lib/exports/receipt-report-pdf';
import { parseCategoryFilter } from '@/lib/receipts/categories';

// Records every query method the export route calls.
const calls: Array<[string, unknown[]]> = [];

vi.mock('@/lib/supabase/env', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));

vi.mock('@/lib/billing/entitlements', () => ({
  resolveUserEntitlements: async () => ({ plan: 'pro' }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => {
    const query: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'is', 'gte', 'lte', 'in', 'order', 'range']) {
      query[method] = (...args: unknown[]) => {
        calls.push([method, args]);
        return query;
      };
    }
    return {
      auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
      from: () => query,
    };
  },
}));

vi.mock('@/lib/supabase/fetch-all', () => ({
  fetchAllRows: async (build: (from: number, to: number) => unknown) => {
    build(0, 999);
    return {
      data: [
        {
          id: 'r1',
          merchant_name: 'Corner Shop',
          category: 'Groceries',
          amount: 12.5,
          currency: 'CAD',
          purchased_at: '2026-12-01T00:00:00.000Z',
        },
      ],
      error: null,
    };
  },
}));

import { GET } from '@/app/api/receipts/export/route';

function exportUrl(categories: string[], format = 'xlsx') {
  const params = new URLSearchParams({ startDate: '2026-12-01', endDate: '2026-12-31', format });
  for (const category of categories) params.append('category', category);
  return new NextRequest(`https://app.example.com/api/receipts/export?${params}`);
}

beforeEach(() => {
  calls.length = 0;
});

describe('receipt export category filter', () => {
  it('limits the export to the chosen categories', async () => {
    const response = await GET(exportUrl(['Groceries', 'Food & Dining']));

    expect(response.status).toBe(200);
    expect(calls).toContainEqual(['in', ['category', ['Groceries', 'Food & Dining']]]);
  });

  it('exports every category when none is chosen', async () => {
    const response = await GET(exportUrl([], 'pdf'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(calls.some(([method]) => method === 'in')).toBe(false);
  });

  it('refuses unknown categories', async () => {
    const response = await GET(exportUrl(['Groceries', 'Not a category']));

    expect(response.status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe('parseCategoryFilter', () => {
  it('trims, drops blanks and repeats', () => {
    expect(parseCategoryFilter([' Travel ', '', 'Travel'])).toEqual(['Travel']);
  });
});

describe('PDF report heading', () => {
  const pdfText = (categories?: string[]) =>
    Buffer.from(
      buildReceiptReportPdf({
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        categories,
        receipts: [],
      })
    ).toString('latin1');

  it('names the chosen categories', () => {
    const text = pdfText(['Groceries', 'Travel']);
    expect(text).toContain('Categories: Groceries, Travel');
    expect(text).toContain('No receipts found in the selected dates and categories.');
  });

  it('keeps the usual heading for all categories', () => {
    expect(pdfText()).toContain('Tax-ready export');
  });
});

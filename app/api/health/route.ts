// =============================================================================
// HEALTH CHECK API ROUTE
// =============================================================================
// GET /api/health
// Returns { status, database, timestamp, environment }.
//
// Vercel calls this once a day (see vercel.json). The tiny database read
// counts as activity, which stops the free Supabase project from being paused
// after a quiet week. Uptime monitors can call it too.
// =============================================================================

import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/admin';

// Never serve a cached answer: each call must reach the database.
export const dynamic = 'force-dynamic';

export async function GET() {
  const body = {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  };

  try {
    // Read a real row. A headers-only request gets an empty 404 from a wrong
    // Supabase address, and supabase-js reports that as success.
    const { data, error } = await createServiceRoleClient().from('plans').select('id').limit(1);

    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('The database did not return a list of plans.');

    return NextResponse.json({ status: 'ok', database: 'ok', ...body }, { status: 200 });
  } catch (error) {
    // Log the details for us; do not send database errors to the browser.
    console.error('Health check failed:', error);
    return NextResponse.json({ status: 'error', database: 'error', ...body }, { status: 503 });
  }
}

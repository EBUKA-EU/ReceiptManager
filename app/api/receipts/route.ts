import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

const RECEIPTS_BUCKET = 'receipts-private';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function getFileExtension(fileName: string, mimeType: string) {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || mimeType === 'image/jpeg') {
    return 'jpg';
  }

  if (lower.endsWith('.png') || mimeType === 'image/png') {
    return 'png';
  }

  return 'pdf';
}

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

  // Preserve any auth/session Set-Cookie headers written during Supabase calls.
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      jsonResponse.headers.append(key, value);
    }
  });

  return jsonResponse;
}

export async function GET(request: NextRequest) {
  // Create a response container so auth cookie refreshes can be attached if needed.
  const response = NextResponse.next();

  // Create an authenticated Supabase client bound to this request/response cycle.
  const supabase = createAuthedClient(request, response);

  // Resolve the signed-in user to scope receipt reads to a single account.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Block unauthenticated access to receipt listing.
  if (!user) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Unauthorized',
        message: 'You must be logged in to view receipts.',
      },
      { status: 401 }
    );
  }

  try {
    // Query only the current user's receipts and return newest purchases first.
    const { data: receipts, error } = await supabase
      .from('receipts')
      .select('id, merchant_name, amount, category, purchased_at, currency, receipt_image_url')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('purchased_at', { ascending: false });

    // Surface database read failures with a structured API error.
    if (error) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Read Error',
          message: error.message,
        },
        { status: 500 }
      );
    }

    // Return a stable array shape, even when the user has no receipts.
    return jsonWithAuthCookies(response, { data: receipts ?? [] }, { status: 200 });
  } catch (error) {
    // Catch unexpected runtime failures (network, serialization, etc.).
    console.error('Failed to list receipts:', error);

    return jsonWithAuthCookies(
      response,
      {
        error: 'Internal Server Error',
        message: 'Failed to list receipts.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonWithAuthCookies(
      response,
      {
        error: 'Unauthorized',
        message: 'You must be logged in to create receipts.',
      },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();

    const merchantName = String(formData.get('merchant_name') ?? '').trim();
    const amountRaw = String(formData.get('amount') ?? '').trim();
    const category = String(formData.get('category') ?? '').trim();
    const notes = String(formData.get('notes') ?? '').trim() || null;
    const purchasedAtRaw = String(formData.get('purchased_at') ?? '').trim();
    const amount = Number(amountRaw);

    if (!merchantName) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'merchant_name is required.',
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount < 0) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'amount must be a non-negative number.',
        },
        { status: 400 }
      );
    }

    if (!category) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'category is required.',
        },
        { status: 400 }
      );
    }

    let purchasedAtIso: string | undefined;
    if (purchasedAtRaw) {
      const parsed = new Date(purchasedAtRaw);
      if (Number.isNaN(parsed.getTime())) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'purchased_at must be a valid date.',
          },
          { status: 400 }
        );
      }
      purchasedAtIso = parsed.toISOString();
    }

    const candidateFile = formData.get('receipt_file');
    let receiptPath: string | null = null;

    if (!(candidateFile instanceof File) || candidateFile.size <= 0) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'receipt_file is required.',
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(candidateFile.type)) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'Unsupported file type. Allowed: JPG, PNG, PDF.',
        },
        { status: 400 }
      );
    }

    if (candidateFile.size > MAX_FILE_SIZE_BYTES) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'File size must be 5MB or smaller.',
        },
        { status: 400 }
      );
    }

    const extension = getFileExtension(candidateFile.name, candidateFile.type);
    receiptPath = `${user.id}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .upload(receiptPath, candidateFile, {
        contentType: candidateFile.type,
        upsert: false,
      });

    if (uploadError) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Storage Upload Error',
          message: uploadError.message,
        },
        { status: 500 }
      );
    }

    const { data: receipt, error: insertError } = await supabase
      .from('receipts')
      .insert({
        user_id: user.id,
        merchant_name: merchantName,
        amount,
        category,
        notes,
        purchased_at: purchasedAtIso,
        receipt_image_url: receiptPath,
      })
      .select('id, merchant_name, amount, receipt_image_url')
      .single();

    if (insertError) {
      if (receiptPath) {
        await supabase.storage.from(RECEIPTS_BUCKET).remove([receiptPath]);
      }

      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Insert Error',
          message: insertError.message,
        },
        { status: 500 }
      );
    }

    return jsonWithAuthCookies(
      response,
      {
        data: receipt,
        message: 'Receipt created successfully.',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Failed to create receipt:', error);

    return jsonWithAuthCookies(
      response,
      {
        error: 'Internal Server Error',
        message: 'Failed to create receipt.',
      },
      { status: 500 }
    );
  }
}

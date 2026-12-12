import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { validateReceiptFile } from '@/lib/ai/validate-receipt';
import { AI_RECEIPT_VALIDATION_ENABLED } from '@/config/ai';
import { isReceiptLimitReached, resolveUserEntitlements } from '@/lib/billing/entitlements';
import { sanitizeStoredOptionalText, sanitizeStoredText } from '@/lib/security/sanitize';
import {
  checkRateLimit,
  recordAllowed,
  releaseInFlight,
  RATE_LIMIT_COOLDOWN_MS,
} from '@/lib/security/rate-limit';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database, ReceiptAiExtractedData } from '@/lib/supabase/types';

const RECEIPTS_BUCKET = 'receipts-private';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const DEFAULT_LIST_PAGE_SIZE = 10;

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

async function logReceiptCreateBlockedAudit(params: {
  userId: string;
  actorRole: string;
  actorName: string;
  plan: string;
  receiptLimit: number | null;
  billingCycleStart: string;
  billingCycleEnd: string | null;
  currentCount: number;
  phase: 'api_precheck' | 'db_trigger';
}) {
  try {
    const serviceClient = createServiceRoleClient();
    await serviceClient.from('audit_logs').insert({
      actor_user_id: params.userId,
      actor_role: params.actorRole,
      actor_name: params.actorName,
      action: 'receipt.create.blocked_limit',
      target_type: 'user',
      target_id: params.userId,
      target_name: params.actorName,
      reason: `Receipt create blocked by plan limit during ${params.phase}.`,
      metadata: {
        plan: params.plan,
        receipt_limit: params.receiptLimit,
        billing_cycle_start: params.billingCycleStart,
        billing_cycle_end: params.billingCycleEnd,
        current_count: params.currentCount,
        phase: params.phase,
      },
    });
  } catch (error) {
    console.error('Failed to write blocked create audit log:', error);
  }
}

async function logRateLimitAbuseAudit(params: {
  userId: string;
  actorRole: string;
  actorName: string;
  plan: string;
}) {
  try {
    const serviceClient = createServiceRoleClient();
    await serviceClient.from('audit_logs').insert({
      actor_user_id: params.userId,
      actor_role: params.actorRole,
      actor_name: params.actorName,
      action: 'receipt.create.rate_limit_abuse',
      target_type: 'user',
      target_id: params.userId,
      target_name: params.actorName,
      reason: 'Repeated receipt creation attempts within the rate-limit cooldown window.',
      metadata: {
        plan: params.plan,
      },
    });
  } catch (error) {
    console.error('Failed to write rate-limit abuse audit log:', error);
  }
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
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim() ?? '';
    const category = searchParams.get('category')?.trim() ?? '';
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(
        1,
        parseInt(searchParams.get('pageSize') ?? String(DEFAULT_LIST_PAGE_SIZE), 10) || 10
      )
    );
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let receiptsQuery = supabase
      .from('receipts')
      .select('id, merchant_name, amount, category, purchased_at, currency, receipt_image_url', {
        count: 'exact',
      })
      .eq('user_id', user.id)
      .is('deleted_at', null);

    if (query) {
      receiptsQuery = receiptsQuery.or(`merchant_name.ilike.%${query}%,category.ilike.%${query}%`);
    }

    if (category) {
      receiptsQuery = receiptsQuery.eq('category', category);
    }

    const {
      data: receipts,
      error,
      count,
    } = await receiptsQuery.order('purchased_at', { ascending: false }).range(from, to);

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
    return jsonWithAuthCookies(
      response,
      {
        data: receipts ?? [],
        pagination: {
          page,
          pageSize,
          totalCount: count ?? 0,
          hasMore: (count ?? 0) > to + 1,
        },
      },
      { status: 200 }
    );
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
    const { data: actorProfile } = await supabase
      .from('profiles')
      .select('full_name, role')
      .eq('id', user.id)
      .maybeSingle();
    const actorName = actorProfile?.full_name?.trim() || user.email || 'Unknown user';
    const actorRole = actorProfile?.role ?? 'user';

    // -----------------------------------------------------------------------
    // Rate limiting — check before any expensive processing.  We resolve
    // entitlements here so the cooldown window can differ by plan.  If the
    // full entitlements object is needed later it is resolved again; the
    // extra query is cheap compared to the file-upload + AI validation path.
    // -----------------------------------------------------------------------
    const earlyEntitlements = await resolveUserEntitlements(user.id);
    const rateLimit = checkRateLimit(user.id, earlyEntitlements.plan);

    if (!rateLimit.allowed) {
      if (rateLimit.isAbuse) {
        await logRateLimitAbuseAudit({
          userId: user.id,
          actorRole,
          actorName,
          plan: earlyEntitlements.plan,
        });
      }

      const retryAfterSec = Math.ceil((rateLimit.retryAfterMs ?? 0) / 1000);
      const jsonRes = jsonWithAuthCookies(
        response,
        {
          error: 'Too Many Requests',
          message: `You are creating receipts too quickly. Please wait ${retryAfterSec} seconds before trying again.`,
          code: 'RATE_LIMIT_EXCEEDED',
          retry_after_ms: rateLimit.retryAfterMs,
        },
        { status: 429 }
      );
      jsonRes.headers.set('Retry-After', String(retryAfterSec));
      return jsonRes;
    }

    const formData = await request.formData();

    // Normalize and sanitize persisted user text fields before validation and insert.
    const merchantName = sanitizeStoredText(formData.get('merchant_name'), { maxLength: 120 });
    const amountRaw = String(formData.get('amount') ?? '').trim();
    const category = sanitizeStoredText(formData.get('category'), { maxLength: 80 });
    // Optional notes are stored as null when empty after sanitization.
    const notes = sanitizeStoredOptionalText(formData.get('notes'), {
      maxLength: 2000,
      preserveNewlines: true,
    });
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

    const entitlements = earlyEntitlements;

    if (entitlements.monthlyReceiptLimit !== null) {
      let usageQuery = supabase
        .from('receipts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', entitlements.billingCycleStart);

      if (entitlements.billingCycleEnd) {
        usageQuery = usageQuery.lt('created_at', entitlements.billingCycleEnd);
      }

      const { count: currentCycleReceiptCount, error: countError } = await usageQuery;

      if (countError) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Database Read Error',
            message: countError.message,
          },
          { status: 500 }
        );
      }

      if (isReceiptLimitReached(currentCycleReceiptCount ?? 0, entitlements.monthlyReceiptLimit)) {
        releaseInFlight(user.id);
        await logReceiptCreateBlockedAudit({
          userId: user.id,
          actorRole,
          actorName,
          plan: entitlements.plan,
          receiptLimit: entitlements.monthlyReceiptLimit,
          billingCycleStart: entitlements.billingCycleStart,
          billingCycleEnd: entitlements.billingCycleEnd,
          currentCount: currentCycleReceiptCount ?? 0,
          phase: 'api_precheck',
        });

        return jsonWithAuthCookies(
          response,
          {
            error: 'Pro subscription required',
            message: `You have reached the ${entitlements.plan === 'free' ? 'Free' : 'current'} plan limit of ${entitlements.monthlyReceiptLimit} receipts for this billing period. Upgrade to Pro for unlimited uploads.`,
            code: 'FREE_PLAN_LIMIT_REACHED',
            upgrade_url: '/pricing',
          },
          { status: 403 }
        );
      }
    }

    const extension = getFileExtension(candidateFile.name, candidateFile.type);
    receiptPath = `${user.id}/${crypto.randomUUID()}.${extension}`;

    // Buffer the file contents once — this buffer is reused for AI validation
    // and then for the storage upload, avoiding stream-consumption issues.
    const fileBuffer = Buffer.from(await candidateFile.arrayBuffer());

    // -----------------------------------------------------------------------
    // AI Validation — run BEFORE uploading to storage so invalid files never
    // reach the bucket. If the AI service is unavailable, the upload is still
    // allowed with a 'pending' validation status.
    // -----------------------------------------------------------------------
    let validationStatus: 'pending' | 'valid' | 'invalid' = 'pending';
    let validationReason: string | null = null;
    let validatedAt: string | null = null;
    let aiExtractedData: ReceiptAiExtractedData = {};

    // While AI validation is switched off (see config/ai.ts), uploads are
    // accepted and stay 'pending'.
    if (AI_RECEIPT_VALIDATION_ENABLED) {
      try {
        const validation = await validateReceiptFile(fileBuffer, candidateFile.type);
        validationStatus = validation.status;
        validationReason = validation.reason;
        validatedAt = new Date().toISOString();
        aiExtractedData = validation.extractedData;

        if (!validation.isValid) {
          releaseInFlight(user.id);
          return jsonWithAuthCookies(
            response,
            {
              error: 'Invalid Receipt',
              message: `The uploaded file was rejected: ${validation.reason}`,
              code: 'AI_VALIDATION_FAILED',
            },
            { status: 422 }
          );
        }
      } catch (aiError) {
        // Only allow the upload to proceed silently when the API key is not
        // configured at all (e.g. local dev without OpenRouter). Any other
        // failure (bad key, model error, network) should surface to the user.
        const isKeyMissing =
          aiError instanceof Error && aiError.message.includes('OPENROUTER_API_KEY');

        if (isKeyMissing) {
          console.warn('AI validation skipped — OPENROUTER_API_KEY not configured.');
        } else {
          console.error('AI validation failed:', aiError);
          releaseInFlight(user.id);
          return jsonWithAuthCookies(
            response,
            {
              error: 'Validation Error',
              message:
                'We could not validate your receipt at this time. Please try again in a moment.',
              code: 'AI_VALIDATION_UNAVAILABLE',
            },
            { status: 503 }
          );
        }
      }
    }

    // Upload the buffered file to Supabase Storage.
    const { error: uploadError } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .upload(receiptPath, fileBuffer, {
        contentType: candidateFile.type,
        upsert: false,
      });

    if (uploadError) {
      releaseInFlight(user.id);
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
        validation_status: validationStatus,
        validation_reason: validationReason,
        validated_at: validatedAt,
        ai_extracted_data: aiExtractedData,
      })
      .select('id, merchant_name, amount, receipt_image_url')
      .single();

    if (insertError) {
      if (receiptPath) {
        await supabase.storage.from(RECEIPTS_BUCKET).remove([receiptPath]);
      }

      const isLimitReachedDbError =
        insertError.code === 'P0001' &&
        (insertError.message?.includes('RECEIPT_LIMIT_REACHED') ||
          insertError.details?.toLowerCase()?.includes('monthly receipt limit reached'));

      if (isLimitReachedDbError) {
        releaseInFlight(user.id);
        await logReceiptCreateBlockedAudit({
          userId: user.id,
          actorRole,
          actorName,
          plan: entitlements.plan,
          receiptLimit: entitlements.monthlyReceiptLimit,
          billingCycleStart: entitlements.billingCycleStart,
          billingCycleEnd: entitlements.billingCycleEnd,
          currentCount: 0,
          phase: 'db_trigger',
        });

        return jsonWithAuthCookies(
          response,
          {
            error: 'Pro subscription required',
            message:
              'You have reached your monthly receipt upload limit. Upgrade to Pro for higher or unlimited uploads.',
            code: 'FREE_PLAN_LIMIT_REACHED',
            upgrade_url: '/pricing',
          },
          { status: 403 }
        );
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

    // Record the successful create — releases the in-flight lock and starts
    // the cooldown window.
    recordAllowed(user.id);

    return jsonWithAuthCookies(
      response,
      {
        data: receipt,
        message: 'Receipt created successfully.',
        cooldown_ms: RATE_LIMIT_COOLDOWN_MS[earlyEntitlements.plan] ?? RATE_LIMIT_COOLDOWN_MS.free,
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

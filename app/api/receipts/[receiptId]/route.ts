import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { AI_RECEIPT_VALIDATION_ENABLED } from '@/config/ai';
import { isAiServiceUnavailable } from '@/lib/ai/bedrock';
import { describeCheckFailure, logReceiptCheck } from '@/lib/ai/receipt-check-log';
import { shortReason, validateReceiptFile } from '@/lib/ai/validate-receipt';
import {
  aiCheckLimitBody,
  consumeAiCheck,
  consumeFileReplacement,
  refundAiCheck,
  releaseInFlight,
  tryAcquireInFlight,
} from '@/lib/security/rate-limit';
import { sanitizeStoredText, sanitizeStoredOptionalText } from '@/lib/security/sanitize';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/api/read-json';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import type { Database } from '@/lib/supabase/types';

const RECEIPTS_BUCKET = 'receipts-private';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

type RouteContext = {
  params: Promise<{
    receiptId: string;
  }>;
};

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
  // Build a Supabase server client that can read/write auth cookies per request.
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

  // Preserve auth/session Set-Cookie headers written during Supabase calls.
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      jsonResponse.headers.append(key, value);
    }
  });

  return jsonResponse;
}

async function getAuthenticatedUser(request: NextRequest, response: NextResponse) {
  // Reuse a single helper for auth checks in both PATCH and DELETE handlers.
  const supabase = createAuthedClient(request, response);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // Return a pre-built unauthorized payload to keep handlers concise.
    return {
      supabase,
      user,
      unauthorizedResponse: jsonWithAuthCookies(
        response,
        {
          error: 'Unauthorized',
          message: 'You must be logged in to manage receipts.',
        },
        { status: 401 }
      ),
    };
  }

  return { supabase, user, unauthorizedResponse: null };
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  // Initialize auth-aware response/client context for this request.
  const response = NextResponse.next();
  const { supabase, user, unauthorizedResponse } = await getAuthenticatedUser(request, response);

  // End early if the user is not signed in.
  if (unauthorizedResponse || !user) {
    return unauthorizedResponse;
  }

  // Resolve dynamic route segment: /api/receipts/[receiptId].
  const { receiptId } = await context.params;

  // Set once this request holds the upload lock, so `finally` never releases
  // a lock that belongs to another request.
  let holdsUploadLock = false;

  try {
    // Read existing row first so we can clean up old file if replacement succeeds.
    const { data: existingReceipt, error: existingReceiptError } = await supabase
      .from('receipts')
      .select('id, receipt_image_url')
      .eq('id', receiptId)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (existingReceiptError) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Read Error',
          message: existingReceiptError.message,
        },
        { status: 500 }
      );
    }

    if (!existingReceipt) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Not Found',
          message: 'Receipt not found.',
        },
        { status: 404 }
      );
    }

    // Support both JSON and multipart form requests for edits.
    const contentType = request.headers.get('content-type') ?? '';

    let merchantNameInput: string | undefined;
    let amountInput: number | undefined;
    let categoryInput: string | null | undefined;
    let purchasedAtInput: string | undefined;
    let notesInput: string | null | undefined;
    let replacementFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const merchantNameRaw = formData.get('merchant_name');
      const amountRaw = formData.get('amount');
      const categoryRaw = formData.get('category');
      const purchasedAtRaw = formData.get('purchased_at');
      const notesRaw = formData.get('notes');
      const candidateFile = formData.get('receipt_file');

      if (typeof merchantNameRaw === 'string') merchantNameInput = merchantNameRaw;
      if (typeof amountRaw === 'string') {
        const trimmedAmount = amountRaw.trim();
        if (trimmedAmount !== '') {
          amountInput = Number(trimmedAmount);
        }
      }
      if (typeof categoryRaw === 'string') categoryInput = categoryRaw;
      if (typeof purchasedAtRaw === 'string') purchasedAtInput = purchasedAtRaw;
      if (typeof notesRaw === 'string') notesInput = notesRaw;
      if (candidateFile instanceof File && candidateFile.size > 0) replacementFile = candidateFile;
    } else {
      const body = ((await readJsonObject(request)) ?? {}) as {
        merchant_name?: string;
        amount?: number;
        category?: string | null;
        purchased_at?: string;
        notes?: string | null;
      };

      merchantNameInput = body.merchant_name;
      amountInput = body.amount;
      categoryInput = body.category;
      purchasedAtInput = body.purchased_at;
      notesInput = body.notes;
    }

    // Build a partial update object containing only valid provided fields.
    const updates: Database['public']['Tables']['receipts']['Update'] = {};

    // Validate and normalize merchant name updates.
    if (typeof merchantNameInput === 'string') {
      // Sanitize merchant text to keep stored values consistent and markup-safe.
      const merchantName = sanitizeStoredText(merchantNameInput, { maxLength: 120 });
      if (!merchantName) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'merchant_name cannot be empty.',
          },
          { status: 400 }
        );
      }
      updates.merchant_name = merchantName;
    }

    // Validate amount updates to prevent invalid numeric writes.
    if (typeof amountInput === 'number') {
      if (!Number.isFinite(amountInput) || amountInput < 0) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'amount must be a non-negative number.',
          },
          { status: 400 }
        );
      }
      updates.amount = amountInput;
    }

    // Allow category updates, but reject empty/null because category is required.
    if (typeof categoryInput === 'string') {
      // Category values are normalized through the shared sanitizer as well.
      const normalizedCategory = sanitizeStoredText(categoryInput, { maxLength: 80 });
      if (!normalizedCategory) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'category is required.',
          },
          { status: 400 }
        );
      }
      updates.category = normalizedCategory;
    }

    if (categoryInput === null) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'category cannot be null.',
        },
        { status: 400 }
      );
    }

    // Allow notes updates, including clearing notes to null.
    if (typeof notesInput === 'string') {
      // Preserve line breaks in notes while neutralizing unsafe delimiters.
      updates.notes = sanitizeStoredOptionalText(notesInput, {
        maxLength: 2000,
        preserveNewlines: true,
      });
    }

    if (notesInput === null) {
      updates.notes = null;
    }

    // Validate date updates and persist as canonical ISO timestamp.
    if (typeof purchasedAtInput === 'string') {
      const parsedDate = new Date(purchasedAtInput);
      if (Number.isNaN(parsedDate.getTime())) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'purchased_at must be a valid date.',
          },
          { status: 400 }
        );
      }
      updates.purchased_at = parsedDate.toISOString();
    }

    // If user uploaded a new receipt file, store it and point the row to new path.
    let newReceiptPath: string | null = null;
    if (replacementFile) {
      if (!ALLOWED_MIME_TYPES.has(replacementFile.type)) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'Unsupported file type. Allowed: JPG, PNG, PDF.',
          },
          { status: 400 }
        );
      }

      if (replacementFile.size > MAX_FILE_SIZE_BYTES) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Bad Request',
            message: 'File size must be 5MB or smaller.',
          },
          { status: 400 }
        );
      }

      // Replacing a file is limited separately from creating receipts, so a
      // wrong file can be fixed right away. Edits without a file never get here.
      if (!tryAcquireInFlight(user.id)) {
        return jsonWithAuthCookies(
          response,
          {
            error: 'Conflict',
            message: 'Another receipt upload is still in progress. Please wait for it to finish.',
            code: 'UPLOAD_IN_PROGRESS',
          },
          { status: 409 }
        );
      }
      holdsUploadLock = true;

      const retryAfterMs = await consumeFileReplacement(user.id);
      if (retryAfterMs > 0) {
        const minutes = Math.ceil(retryAfterMs / 60_000);
        const limitedResponse = jsonWithAuthCookies(
          response,
          {
            error: 'Too Many Requests',
            message: `You've replaced files too many times. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}. You can still edit the other details.`,
            code: 'RATE_LIMIT_EXCEEDED',
            retry_after_ms: retryAfterMs,
          },
          { status: 429 }
        );
        limitedResponse.headers.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
        return limitedResponse;
      }

      const fileBuffer = Buffer.from(await replacementFile.arrayBuffer());

      // A new file needs a new validation: the old result described the old
      // file. While AI validation is off (config/ai.ts) it goes back to pending.
      updates.validation_status = 'pending';
      updates.validation_reason = null;
      updates.validated_at = null;
      updates.ai_extracted_data = {};

      if (AI_RECEIPT_VALIDATION_ENABLED) {
        const aiRetryAfterMs = await consumeAiCheck(user.id);
        if (aiRetryAfterMs > 0) {
          const limitedResponse = jsonWithAuthCookies(response, aiCheckLimitBody(aiRetryAfterMs), {
            status: 429,
          });
          limitedResponse.headers.set('Retry-After', String(Math.ceil(aiRetryAfterMs / 1000)));
          return limitedResponse;
        }

        try {
          const validation = await validateReceiptFile(fileBuffer, replacementFile.type);
          await logReceiptCheck({
            userId: user.id,
            receiptId,
            kind: 'replacement',
            outcome: validation.status === 'valid' ? 'valid' : 'invalid',
            reason: validation.reason,
            extractedData: validation.extractedData,
            fileType: replacementFile.type,
          });

          if (!validation.isValid) {
            return jsonWithAuthCookies(
              response,
              {
                error: 'Invalid Receipt',
                message: `This file was not accepted. ${shortReason(validation.reason)}`,
                code: 'AI_VALIDATION_FAILED',
              },
              { status: 422 }
            );
          }

          await refundAiCheck(user.id);

          updates.validation_status = validation.status;
          updates.validation_reason = validation.reason;
          updates.validated_at = new Date().toISOString();
          updates.ai_extracted_data = validation.extractedData;
        } catch (aiError) {
          await logReceiptCheck({
            userId: user.id,
            receiptId,
            kind: 'replacement',
            outcome: isAiServiceUnavailable(aiError) ? 'unavailable' : 'error',
            reason: describeCheckFailure(aiError),
            fileType: replacementFile.type,
          });
          if (isAiServiceUnavailable(aiError)) {
            // AWS unavailable: keep the replacement and leave it 'pending'
            // (set above). Not the user's fault, so not counted against them.
            console.error('AI validation unavailable for replacement file:', aiError);
            await refundAiCheck(user.id);
          } else {
            console.error('AI validation failed for replacement file:', aiError);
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

      const extension = getFileExtension(replacementFile.name, replacementFile.type);
      newReceiptPath = `${user.id}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(RECEIPTS_BUCKET)
        .upload(newReceiptPath, fileBuffer, {
          contentType: replacementFile.type,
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

      updates.receipt_image_url = newReceiptPath;
    }

    // Reject empty patch requests so the API contract is explicit.
    if (Object.keys(updates).length === 0) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Bad Request',
          message: 'At least one field is required for update.',
        },
        { status: 400 }
      );
    }

    // Update only the target receipt owned by the current authenticated user.
    // Replacing the file also resets validation, which the database only
    // accepts from the service role; the id, owner and not-deleted filters
    // below keep that write to this user's own live receipt.
    const writeClient = replacementFile ? createServiceRoleClient() : supabase;
    const { data: updatedReceipt, error } = await writeClient
      .from('receipts')
      .update(updates)
      .eq('id', receiptId)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .select('id, merchant_name, amount, category, purchased_at, notes, currency')
      .maybeSingle();

    // Surface update failures from Supabase.
    if (error) {
      if (newReceiptPath) {
        await supabase.storage.from(RECEIPTS_BUCKET).remove([newReceiptPath]);
      }

      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Update Error',
          message: error.message,
        },
        { status: 500 }
      );
    }

    // Return 404 when the record does not exist or is not owned by this user.
    if (!updatedReceipt) {
      if (newReceiptPath) {
        await supabase.storage.from(RECEIPTS_BUCKET).remove([newReceiptPath]);
      }

      return jsonWithAuthCookies(
        response,
        {
          error: 'Not Found',
          message: 'Receipt not found.',
        },
        { status: 404 }
      );
    }

    // Remove the old stored file only after the new path is committed in DB.
    if (
      newReceiptPath &&
      existingReceipt.receipt_image_url &&
      existingReceipt.receipt_image_url !== newReceiptPath
    ) {
      await supabase.storage.from(RECEIPTS_BUCKET).remove([existingReceipt.receipt_image_url]);
    }

    // Return updated record for immediate UI refresh if needed.
    return jsonWithAuthCookies(
      response,
      {
        data: updatedReceipt,
        message: 'Receipt updated successfully.',
      },
      { status: 200 }
    );
  } catch (error) {
    // Handle unexpected runtime errors gracefully.
    console.error('Failed to update receipt:', error);

    return jsonWithAuthCookies(
      response,
      {
        error: 'Internal Server Error',
        message: 'Failed to update receipt.',
      },
      { status: 500 }
    );
  } finally {
    if (holdsUploadLock) releaseInFlight(user.id);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  // Initialize auth-aware response/client context for this request.
  const response = NextResponse.next();
  const { supabase, user, unauthorizedResponse } = await getAuthenticatedUser(request, response);

  // End early if the user is not signed in.
  if (unauthorizedResponse || !user) {
    return unauthorizedResponse;
  }

  // Resolve dynamic route segment: /api/receipts/[receiptId].
  const { receiptId } = await context.params;

  try {
    // Read the target row first so we can verify ownership and capture file path.
    const { data: receipt, error: readError } = await supabase
      .from('receipts')
      .select('id, user_id, receipt_image_url')
      .eq('id', receiptId)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    // Surface read failures from Supabase.
    if (readError) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Read Error',
          message: readError.message,
        },
        { status: 500 }
      );
    }

    // Return 404 when the record does not exist or is not owned by this user.
    if (!receipt) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Not Found',
          message: 'Receipt not found.',
        },
        { status: 404 }
      );
    }

    // Delete only the target row owned by this user.
    const { error: deleteError } = await supabase
      .from('receipts')
      .delete()
      .eq('id', receiptId)
      .eq('user_id', user.id);

    // Surface delete failures from Supabase.
    if (deleteError) {
      return jsonWithAuthCookies(
        response,
        {
          error: 'Database Delete Error',
          message: deleteError.message,
        },
        { status: 500 }
      );
    }

    // Best-effort cleanup: remove uploaded file after row deletion succeeds.
    if (receipt.receipt_image_url) {
      await supabase.storage.from(RECEIPTS_BUCKET).remove([receipt.receipt_image_url]);
    }

    // Return success so the UI can keep the optimistic delete state.
    return jsonWithAuthCookies(
      response,
      {
        message: 'Receipt deleted successfully.',
      },
      { status: 200 }
    );
  } catch (error) {
    // Handle unexpected runtime errors gracefully.
    console.error('Failed to delete receipt:', error);

    return jsonWithAuthCookies(
      response,
      {
        error: 'Internal Server Error',
        message: 'Failed to delete receipt.',
      },
      { status: 500 }
    );
  }
}

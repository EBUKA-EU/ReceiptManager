// Server-only: records each AI receipt check in public.receipt_checks.

import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database, ReceiptAiExtractedData } from '@/lib/supabase/types';

export type ReceiptCheckOutcome = Database['public']['Tables']['receipt_checks']['Row']['outcome'];

export type ReceiptCheckEntry = {
  userId: string;
  receiptId?: string | null;
  kind: 'upload' | 'replacement';
  outcome: ReceiptCheckOutcome;
  reason?: string | null;
  extractedData?: ReceiptAiExtractedData;
  fileType: string;
};

/** Short description of why a check could not run, for the log. */
export function describeCheckFailure(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** Longest reason kept; the model's answers are normally a few sentences. */
const REASON_MAX_LENGTH = 1000;

/**
 * Saves one check. Never throws: a missing table (migration not run yet) or a
 * database error must not stop the upload, so problems are only logged.
 */
export async function logReceiptCheck(entry: ReceiptCheckEntry): Promise<void> {
  try {
    const { error } = await createServiceRoleClient()
      .from('receipt_checks')
      .insert({
        user_id: entry.userId,
        receipt_id: entry.receiptId ?? null,
        kind: entry.kind,
        outcome: entry.outcome,
        reason: entry.reason?.slice(0, REASON_MAX_LENGTH) ?? null,
        extracted_data: entry.extractedData ?? {},
        file_type: entry.fileType,
      });

    if (error) console.warn('Could not save the receipt check log:', error.message);
  } catch (error) {
    console.warn('Could not save the receipt check log:', error);
  }
}

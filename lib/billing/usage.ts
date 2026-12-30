import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserEntitlements } from '@/lib/billing/entitlements';
import type { Database } from '@/lib/supabase/types';

/**
 * Counts the user's uploads in their current billing period. This reads the
 * upload record rather than the receipts, so deleted receipts still count. The
 * database applies the same rule when a receipt is saved.
 */
export async function countUploadsThisPeriod(
  supabase: SupabaseClient<Database>,
  userId: string,
  period: Pick<UserEntitlements, 'billingCycleStart' | 'billingCycleEnd'>
): Promise<{ count: number; error: { message: string } | null }> {
  let query = supabase
    .from('receipt_uploads')
    .select('receipt_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', period.billingCycleStart);

  if (period.billingCycleEnd) {
    query = query.lt('created_at', period.billingCycleEnd);
  }

  const { count, error } = await query;
  return { count: count ?? 0, error };
}

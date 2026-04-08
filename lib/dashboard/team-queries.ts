// Server-side query to fetch active team members for the About page.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type TeamMember = Database['public']['Tables']['team_members']['Row'];

/**
 * Fetch all active team members ordered by display_order.
 * Used on the public About page — no auth required.
 */
export async function getTeamMembers(supabase: SupabaseClient<Database>): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .from('team_members')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });

  if (error) {
    throw new Error(`Failed to load team members: ${error.message}`);
  }

  return data ?? [];
}

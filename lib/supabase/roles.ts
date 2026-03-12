import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type AppRole = Database['public']['Tables']['profiles']['Row']['role'];

// Resolves the effective role for a signed-in user using auth metadata first,
// then falling back to profiles.role when metadata is missing.
export async function resolveUserRole(
  supabase: Pick<SupabaseClient<Database>, 'from'>,
  user: Pick<User, 'id' | 'app_metadata'>
): Promise<AppRole | null> {
  const metadataRole = user.app_metadata?.role;

  if (metadataRole === 'admin' || metadataRole === 'user') {
    return metadataRole;
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Failed to resolve user role from profiles:', error);
    return null;
  }

  return profile?.role ?? null;
}

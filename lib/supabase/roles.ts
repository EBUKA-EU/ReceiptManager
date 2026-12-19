import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import type { AppRole } from '@/lib/supabase/types';

export type { AppRole };

const VALID_ROLES = new Set<AppRole>(['user', 'admin', 'owner']);

function isValidRole(value: unknown): value is AppRole {
  return typeof value === 'string' && VALID_ROLES.has(value as AppRole);
}

// Resolves the effective role for a signed-in user.
// Priority: JWT user_role claim > auth app_metadata > profiles.role > fallback.
export async function resolveUserRole(
  supabase: Pick<SupabaseClient<Database>, 'from' | 'auth'>,
  user: Pick<User, 'id' | 'app_metadata'>
): Promise<AppRole> {
  // 1. Read profiles.role as the canonical source of truth.
  // JWT/app_metadata can be stale until tokens refresh.
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error('Failed to resolve user role from profiles:', error);
  }

  const profileRole = profile?.role;
  if (profileRole && isValidRole(profileRole)) {
    return profileRole;
  }

  // 2. Try JWT claim (set by custom_access_token_hook)
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const jwtRole = session?.access_token ? parseJwtRole(session.access_token) : null;

  if (jwtRole && isValidRole(jwtRole)) {
    return jwtRole;
  }

  // 3. Fallback to auth app_metadata
  const metadataRole = user.app_metadata?.role;
  if (isValidRole(metadataRole)) {
    return metadataRole;
  }

  return 'user';
}

// Picks the strongest of a user's roles, matching custom_access_token_hook
// (owner > admin > user). Used to keep profiles.role in step with user_roles.
export function highestRole(roles: ReadonlyArray<string | null | undefined>): AppRole {
  if (roles.includes('owner')) return 'owner';
  if (roles.includes('admin')) return 'admin';
  return 'user';
}

// Checks if a role has admin-level access (admin or owner).
export function isAdminOrOwner(role: AppRole): boolean {
  return role === 'admin' || role === 'owner';
}

// Decode user_role from JWT access token (base64url payload).
function parseJwtRole(accessToken: string): string | null {
  try {
    const parts = accessToken.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    return payload.user_role ?? null;
  } catch {
    return null;
  }
}

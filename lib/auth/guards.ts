// Centralized server-side auth guard helpers.
// Import and call these at the top of any Server Component or Route Handler
// that needs authentication or a specific role.

import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import type { AppRole } from '@/lib/supabase/types';
import type { User } from '@supabase/supabase-js';

export type AuthContext = {
  user: User;
  role: AppRole;
};

/**
 * Ensures the current request has an authenticated session.
 * Redirects to /login if unauthenticated.
 */
export async function requireAuth(loginRedirect = '/login'): Promise<AuthContext> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(loginRedirect);
  }

  const role = await resolveUserRole(supabase, user);
  return { user, role };
}

/**
 * Ensures the current request is authenticated AND has admin or owner role.
 * Redirects to /login if unauthenticated. Redirects to /dashboard if unauthorized.
 */
export async function requireAdmin(next?: string): Promise<AuthContext> {
  const loginUrl = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(loginUrl);
  }

  const role = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(role)) {
    redirect('/dashboard');
  }

  return { user, role };
}

/**
 * Ensures the current request is authenticated AND has the owner role.
 * Redirects to /login if unauthenticated. Redirects to /dashboard if unauthorized.
 */
export async function requireOwner(next?: string): Promise<AuthContext> {
  const loginUrl = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(loginUrl);
  }

  const role = await resolveUserRole(supabase, user);

  if (role !== 'owner') {
    redirect('/dashboard');
  }

  return { user, role };
}

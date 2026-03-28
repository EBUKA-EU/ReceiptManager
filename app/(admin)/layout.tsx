// Layout for all /admin/* and /owner/* routes (both live in this route group).
// Provides the DashboardShell with admin/owner context.
// Unauthenticated users → /login. Non-admin/owner users → /dashboard.
// Individual pages add their own owner-specific guards where needed.

import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import DashboardShell from '@/components/dashboard/DashboardShell';

export default async function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const role = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(role)) {
    redirect('/dashboard');
  }

  return (
    <DashboardShell role={role} userEmail={user.email ?? ''}>
      {children}
    </DashboardShell>
  );
}

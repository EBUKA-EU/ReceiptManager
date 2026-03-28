// Layout for all /dashboard/* routes.
// Provides the DashboardShell (sidebar + mobile header) for every page in this group.
// Acts as the first auth gate: unauthenticated users are redirected to /login.
// Individual pages may add their own role checks for additional defence-in-depth.

import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveUserRole } from '@/lib/supabase/roles';
import DashboardShell from '@/components/dashboard/DashboardShell';

export default async function DashboardGroupLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const role = await resolveUserRole(supabase, user);

  return (
    <DashboardShell role={role} userEmail={user.email ?? ''}>
      {children}
    </DashboardShell>
  );
}

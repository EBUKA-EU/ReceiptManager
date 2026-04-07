// Layout for authentication pages (login, signup, forgot/reset password).
// Keeps the shared top navigation visible for unauthenticated users.

import Navbar from '@/components/layout/Navbar';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <>
      <Navbar initialIsAuthenticated={Boolean(user)} />
      <main className="min-h-screen bg-background">{children}</main>
    </>
  );
}

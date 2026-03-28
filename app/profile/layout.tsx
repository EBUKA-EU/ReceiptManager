// Layout for the /profile route — keeps the global Navbar and Footer
// so the profile page feels like part of the marketing/authenticated shell.

import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <>
      <Navbar initialIsAuthenticated={Boolean(user)} />
      <main className="min-h-screen">{children}</main>
      <Footer />
    </>
  );
}

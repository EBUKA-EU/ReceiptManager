// Layout for all public-facing marketing pages (home, about, pricing, etc.)
// Adds the global Navbar and Footer so pages in this group don't need to include them.

import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import VisitorChatbot from '@/components/marketing/VisitorChatbot';
import { AI_CHATBOTS_ENABLED } from '@/config/ai';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <>
      <Navbar initialIsAuthenticated={Boolean(user)} />
      <main className="min-h-screen">{children}</main>
      <Footer />
      {AI_CHATBOTS_ENABLED && <VisitorChatbot />}
    </>
  );
}

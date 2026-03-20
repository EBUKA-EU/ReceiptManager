// =============================================================================
// ROOT LAYOUT
// =============================================================================
// This is the root layout that wraps every page in your application.
// It includes the global font, navbar, and footer.
//
// STUDENT: Update the metadata below with your actual app name and description.
// To change fonts, replace Inter with any Google Font from:
//   https://fonts.google.com/
//
// How to change fonts:
//   1. Import a different font from 'next/font/google'
//   2. Replace `Inter` with your chosen font
//   3. Update the CSS variable name if needed
//   4. Update globals.css to reference the new CSS variable
//
// See /docs/styling.md for detailed font configuration guidance.
// =============================================================================

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import ThemeProvider from '@/components/theme/ThemeProvider';
import { createServerSupabaseClient } from '@/lib/supabase/server';

// --- Font Configuration ---
// next/font automatically optimizes fonts — no external requests at runtime.
// The font is loaded at build time and served as a local asset.
const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

// --- Metadata ---
// STUDENT: Replace these placeholder values with your actual app information.
// See /docs/performance.md for more on metadata and SEO.
export const metadata: Metadata = {
  title: {
    default: 'Receipt Manager',
    template: '%s | Receipt Manager',
  },
  description:
    'Track, organize, and manage your receipts in one place. Simplify expenses and stay on top of spending.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var dark=false;try{var s=window.localStorage.getItem('receipt-manager-theme');var d=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;dark=s==='dark'||(s!=='light'&&d);}catch(e){var d=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;dark=!!d;}document.documentElement.classList.toggle('dark',!!dark);})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <Navbar initialIsAuthenticated={Boolean(user)} />
          <main className="min-h-screen">{children}</main>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}

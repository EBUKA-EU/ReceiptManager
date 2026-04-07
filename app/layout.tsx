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
import { Inter, Geist } from 'next/font/google';
import './globals.css';
import ThemeProviders from '@/components/theme/ThemeProviders';
import { Toaster } from 'sonner';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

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
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: {
    default: 'Receipt Manager',
    template: '%s | Receipt Manager',
  },
  description:
    'Track, organize, and manage your receipts in one place. Simplify expenses and stay on top of spending.',
  openGraph: {
    type: 'website',
    siteName: 'Receipt Manager',
    title: 'Receipt Manager',
    description:
      'Track, organize, and manage your receipts in one place. Simplify expenses and stay on top of spending.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn('font-sans', geist.variable, inter.variable)}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <ThemeProviders>
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProviders>
      </body>
    </html>
  );
}

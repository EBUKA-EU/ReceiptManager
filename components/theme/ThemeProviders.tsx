'use client';

import { ThemeProvider } from 'next-themes';

/**
 * next-themes handles system preference, localStorage persistence, and the
 * `dark` class on `<html>`. See docs/styling.md (Dark Mode).
 */
export default function ThemeProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="receipt-manager-theme"
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}

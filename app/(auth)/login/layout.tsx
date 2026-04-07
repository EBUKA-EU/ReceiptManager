import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Log In',
  description: 'Sign in to your Receipt Manager account to manage your receipts and expenses.',
  openGraph: {
    title: 'Log In',
    description: 'Sign in to your Receipt Manager account to manage your receipts and expenses.',
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign Up',
  description:
    'Create a free Receipt Manager account to start tracking and organizing your receipts.',
  openGraph: {
    title: 'Sign Up',
    description:
      'Create a free Receipt Manager account to start tracking and organizing your receipts.',
  },
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}

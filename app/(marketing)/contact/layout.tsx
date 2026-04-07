import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact Us',
  description:
    'Have a question or feedback? Get in touch with the Receipt Manager team through our contact form.',
  openGraph: {
    title: 'Contact Us',
    description:
      'Have a question or feedback? Get in touch with the Receipt Manager team through our contact form.',
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Checkout Success',
  description: 'Your Stripe Checkout session completed successfully.',
  openGraph: {
    title: 'Checkout Success',
    description: 'Your Stripe Checkout session completed successfully.',
  },
};

type PricingSuccessPageProps = {
  searchParams: Promise<{
    session_id?: string;
  }>;
};

export default async function PricingSuccessPage({ searchParams }: PricingSuccessPageProps) {
  const { session_id: sessionId } = await searchParams;

  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-background p-8 text-center shadow-sm">
        <p className="text-sm font-medium uppercase tracking-[0.25em] text-primary">
          Payment Received
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
          Checkout completed
        </h1>
        <p className="mt-4 text-base text-muted-foreground">
          Stripe returned you to Receipt Manager successfully. Subscription syncing is handled
          separately, but your test checkout flow is now connected.
        </p>
        {sessionId && (
          <p className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Stripe session: <span className="font-medium text-foreground">{sessionId}</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go to dashboard
          </Link>
          <Link
            href="/profile"
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            View profile
          </Link>
        </div>
      </div>
    </div>
  );
}

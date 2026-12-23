import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PRO_CHECKOUT_ENABLED } from '@/config/billing';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Receipt Manager pricing plans — find the right plan for your needs.',
  openGraph: {
    title: 'Pricing',
    description: 'Receipt Manager pricing plans — find the right plan for your needs.',
  },
};

const tiers = [
  {
    name: 'Free',
    price: '$0',
    period: '/month',
    description: 'A simple starting point for storing and organizing personal receipts.',
    features: [
      '22 receipt uploads a month',
      'AI check that every upload is a real receipt',
      'Receipt text read automatically to fill in the form',
      'Search, categories and notes',
      'Private storage and CSV data export',
    ],
    cta: 'Start Free',
    href: '/signup',
    highlighted: false,
  },
  {
    name: 'Pro',
    price: '$19',
    period: '/month',
    description: 'For users who want unlimited uploads and report exports.',
    features: [
      'Everything in Free',
      'Unlimited receipt uploads',
      'Shorter wait between uploads (1 minute instead of 2)',
      'PDF and Excel reports by date range and category',
      'Cancel any time; Pro stays active until the end of the billing period',
    ],
    cta: 'Upgrade to Pro',
    href: '/api/stripe/checkout',
    highlighted: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For teams that need managed rollout, custom billing, and admin workflows.',
    features: [
      'Everything in Pro',
      'Custom pricing and invoicing',
      'Onboarding help for your team',
      'Priority support',
    ],
    cta: 'Contact Sales',
    href: '/contact',
    highlighted: false,
  },
];

function ctaClassName(highlighted: boolean) {
  return `block w-full rounded-lg px-4 py-3 text-center text-sm font-medium transition-colors ${
    highlighted
      ? 'bg-primary text-primary-foreground hover:bg-primary/90'
      : 'border border-border text-foreground hover:bg-muted'
  }`;
}

type PricingPageProps = {
  searchParams: Promise<{
    checkout?: string;
  }>;
};

export default async function PricingPage({ searchParams }: PricingPageProps) {
  const { checkout } = await searchParams;

  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="text-center">
          <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary">Pricing</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Transparent plans for every stage
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
            {PRO_CHECKOUT_ENABLED
              ? 'Start free, then upgrade to Pro when you are ready.'
              : 'Start free today. The Pro plan is coming soon.'}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Prices are in Canadian dollars (CAD).
          </p>
        </div>

        {checkout === 'cancelled' && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Checkout was cancelled before payment completed. Your account remains on the Free plan.
          </div>
        )}

        <div className="mt-16 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {tiers.map((tier) => (
            <Card
              key={tier.name}
              className={
                tier.highlighted
                  ? 'border-primary bg-primary/5 shadow-lg'
                  : 'border-border bg-background'
              }
            >
              <CardHeader>
                {tier.highlighted && <Badge className="mb-2 w-fit">Most Popular</Badge>}
                <CardTitle className="text-xl">{tier.name}</CardTitle>
                <CardDescription>{tier.description}</CardDescription>
                <div className="mt-4">
                  <span className="text-4xl font-bold text-foreground">{tier.price}</span>
                  {tier.period && <span className="text-muted-foreground">{tier.period}</span>}
                </div>
              </CardHeader>

              <CardContent>
                <ul className="space-y-3">
                  {tier.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-3 text-sm text-muted-foreground"
                    >
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>

              <CardFooter>
                {tier.name === 'Pro' && !PRO_CHECKOUT_ENABLED ? (
                  <button
                    type="button"
                    disabled
                    className="block w-full cursor-not-allowed rounded-lg bg-muted px-4 py-3 text-center text-sm font-medium text-muted-foreground"
                  >
                    Coming soon
                  </button>
                ) : tier.href.startsWith('/api/') ? (
                  // A plain link for API routes: <Link> would prefetch the
                  // checkout route and create a Stripe session without a click.
                  <a href={tier.href} className={ctaClassName(tier.highlighted)}>
                    {tier.cta}
                  </a>
                ) : (
                  <Link href={tier.href} className={ctaClassName(tier.highlighted)}>
                    {tier.cta}
                  </Link>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

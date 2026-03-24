import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Receipt Manager pricing plans — find the right plan for your needs.',
};

const tiers = [
  {
    name: 'Free',
    price: '$0',
    period: '/month',
    description: 'A simple starting point for storing and organizing personal receipts.',
    features: [
      'Upload and manage receipts in your dashboard',
      'Private receipt file storage',
      'Basic categories and notes',
      'Core account and profile management',
    ],
    cta: 'Start Free',
    href: '/signup',
    highlighted: false,
  },
  {
    name: 'Pro',
    price: '$19',
    period: '/month',
    description: 'For users who want premium features and a proper upgrade path via Stripe.',
    features: [
      'Everything in Free',
      'Stripe-hosted checkout flow',
      'Prepared foundation for premium feature gating',
      'Subscription-ready billing architecture',
      'Better support for advanced account workflows',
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
      'Custom onboarding',
      'Admin workflow planning',
      'Dedicated support path',
      'Team-focused setup consultation',
    ],
    cta: 'Contact Sales',
    href: '/contact',
    highlighted: false,
  },
];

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
            Start free, then upgrade through Stripe Checkout when you are ready to unlock the Pro
            plan in test mode.
          </p>
        </div>

        {checkout === 'cancelled' && (
          <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Checkout was cancelled before payment completed. Your account remains on the Free plan.
          </div>
        )}

        <div className="mt-16 grid grid-cols-1 gap-8 md:grid-cols-3">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`rounded-2xl border p-8 ${
                tier.highlighted
                  ? 'border-primary bg-primary/5 shadow-lg'
                  : 'border-border bg-background'
              }`}
            >
              {tier.highlighted && (
                <span className="mb-4 inline-block rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                  Most Popular
                </span>
              )}
              <h2 className="text-xl font-semibold text-foreground">{tier.name}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{tier.description}</p>

              <div className="mt-6">
                <span className="text-4xl font-bold text-foreground">{tier.price}</span>
                {tier.period && <span className="text-muted-foreground">{tier.period}</span>}
              </div>

              <ul className="mt-8 space-y-3">
                {tier.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-3 text-sm text-muted-foreground"
                  >
                    <svg
                      className="mt-0.5 h-5 w-5 flex-shrink-0 text-primary"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                    {feature}
                  </li>
                ))}
              </ul>

              <Link
                href={tier.href}
                className={`mt-8 block w-full rounded-lg px-4 py-3 text-center text-sm font-medium transition-colors ${
                  tier.highlighted
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                    : 'border border-border text-foreground hover:bg-muted'
                }`}
              >
                {tier.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

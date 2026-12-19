import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const billing = vi.hoisted(() => ({ enabled: false }));

vi.mock('@/config/billing', () => ({
  get PRO_CHECKOUT_ENABLED() {
    return billing.enabled;
  },
}));

import PricingPage from '@/app/(marketing)/pricing/page';
import ExportReceiptsButton from '@/components/receipts/ExportReceiptsButton';

async function renderPricing() {
  render(await PricingPage({ searchParams: Promise.resolve({}) }));
}

const checkoutLink = () => document.querySelector('a[href="/api/stripe/checkout"]');

beforeEach(() => {
  billing.enabled = false;
});

describe('Pro upgrade links', () => {
  it('shows Pro as coming soon on the pricing page while checkout is off', async () => {
    await renderPricing();

    expect(checkoutLink()).toBeNull();
    expect(screen.getByText('Coming soon')).toHaveProperty('disabled', true);
    expect(screen.queryByText(/test mode/i)).toBeNull();
  });

  it('links to checkout from the pricing page when it is on', async () => {
    billing.enabled = true;
    await renderPricing();

    expect(checkoutLink()?.textContent).toBe('Upgrade to Pro');
    expect(screen.queryByText('Coming soon')).toBeNull();
  });

  it('only offers an upgrade on the export button when checkout is on', () => {
    const { unmount } = render(<ExportReceiptsButton isPro={false} />);
    expect(document.querySelector('a[href="/pricing"]')).toBeNull();
    unmount();

    billing.enabled = true;
    render(<ExportReceiptsButton isPro={false} />);
    expect(document.querySelector('a[href="/pricing"]')).not.toBeNull();
  });
});

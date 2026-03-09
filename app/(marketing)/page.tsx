// =============================================================================
// LANDING PAGE (Home)
// =============================================================================
// This is the main marketing landing page for your SaaS application.
//
// STUDENT: Replace ALL placeholder content with your actual product information:
//   - Hero section: your headline, tagline, and call-to-action
//   - Features section: your product's actual features
//   - Testimonials: real or realistic testimonials
//   - CTA section: your actual conversion messaging
//
// This page uses Server Components by default (no 'use client' directive).
// See /docs/performance.md for when to use Server vs Client Components.
// =============================================================================

import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Receipt Manager — Track receipts, simplify expenses',
  description:
    'Track, organize, and manage your receipts in one place. Simplify expenses and stay on top of spending with a clean dashboard and easy categorization.',
};

function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M16.704 5.29a1 1 0 010 1.414l-7.2 7.2a1 1 0 01-1.414 0l-3.2-3.2a1 1 0 111.414-1.414l2.493 2.493 6.493-6.493a1 1 0 011.414 0z"
            clipRule="evenodd"
          />
        </svg>
      </span>
      <span className="text-sm text-muted-foreground">{children}</span>
    </li>
  );
}

export default function HomePage() {
  return (
    <div className="relative overflow-hidden bg-background">
      {/* ===== Background: mesh + grid + glow ===== */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        {/* Mesh gradient blobs */}
        <div className="absolute -top-32 left-1/2 h-[520px] w-[920px] -translate-x-1/2 rounded-full bg-gradient-to-r from-primary/20 via-primary/10 to-transparent blur-3xl" />
        <div className="absolute -top-24 right-[-180px] h-[420px] w-[420px] rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute bottom-[-220px] left-[-180px] h-[520px] w-[520px] rounded-full bg-primary/10 blur-3xl" />

        {/* Subtle grid */}
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgb(255 255 255 / 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.08) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        {/* Soft vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background to-muted/40" />
      </div>

      {/* ===== HERO ===== */}
      <section className="px-4 pb-16 pt-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          {/* Announcement pill */}
          <div className="mx-auto mb-8 flex max-w-3xl justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-4 py-2 text-xs text-muted-foreground shadow-sm backdrop-blur">
              <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 font-medium text-primary">
                New
              </span>
              <span>Upload → organize → export receipts in minutes.</span>
            </div>
          </div>

          <div className="grid items-center gap-12 lg:grid-cols-2">
            {/* Left: copy */}
            <div className="text-center lg:text-left">
              <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Receipt tracking that feels{' '}
                <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                  effortless
                </span>
                .
              </h1>

              <p className="mt-6 max-w-xl text-lg text-muted-foreground sm:text-xl lg:mx-0 lg:max-w-2xl">
                Receipt Manager helps you{' '}
                <span className="text-foreground/90">organize receipts</span>,{' '}
                <span className="text-foreground/90">track spending</span>, and{' '}
                <span className="text-foreground/90">export reports</span> for taxes,
                reimbursements, and budgeting — without messy folders or spreadsheets.
              </p>

              <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
                <Link
                  href="/signup"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90 sm:w-auto"
                >
                  Upload Receipt
                  <span className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>

                <Link
                  href="/pricing"
                  className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-background/70 px-6 py-3 text-sm font-medium text-foreground shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-muted sm:w-auto"
                >
                  View Pricing
                </Link>
              </div>

              {/* Mini benefits */}
              <ul className="mt-10 grid max-w-xl gap-3 text-left sm:grid-cols-2 lg:mx-0">
                <CheckItem>Search by vendor, date, category, or amount</CheckItem>
                <CheckItem>Export clean reports for tax time & claims</CheckItem>
                <CheckItem>Stay organized across personal & business receipts</CheckItem>
                <CheckItem>Built to keep your data private and secure</CheckItem>
              </ul>
            </div>

            {/* Right: “product preview” card */}
            <div className="mx-auto w-full max-w-lg lg:max-w-none">
              <div className="relative rounded-2xl border border-border bg-background/70 p-6 shadow-xl backdrop-blur">
                {/* top bar */}
                <div className="mb-6 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/20" />
                  </div>
                  <span className="text-xs text-muted-foreground">Dashboard Preview</span>
                </div>

                {/* content */}
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-muted/30 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-foreground">This Month</p>
                        <p className="text-xs text-muted-foreground">Receipts captured</p>
                      </div>
                      <p className="text-2xl font-semibold text-foreground">42</p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-background p-4">
                      <p className="text-xs text-muted-foreground">Top Category</p>
                      <p className="mt-1 text-sm font-medium text-foreground">Groceries</p>
                      <p className="mt-2 text-xs text-muted-foreground">12 receipts</p>
                    </div>
                    <div className="rounded-xl border border-border bg-background p-4">
                      <p className="text-xs text-muted-foreground">Total Spend</p>
                      <p className="mt-1 text-sm font-medium text-foreground">$1,248.30</p>
                      <p className="mt-2 text-xs text-muted-foreground">Across all categories</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">Export</p>
                      <span className="rounded-full bg-primary/15 px-2 py-1 text-xs font-medium text-primary">
                        CSV / PDF
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Generate a report for tax filing or reimbursement in one click.
                    </p>
                    <div className="mt-4 h-2 w-full rounded-full bg-muted">
                      <div className="h-2 w-[72%] rounded-full bg-primary/60" />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Report completeness: 72%</p>
                  </div>
                </div>

                {/* glow ring */}
                <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-primary/10" />
              </div>
            </div>
          </div>

          {/* Social proof stats */}
          <div className="mt-16 grid gap-6 rounded-2xl border border-border bg-background/60 p-8 text-center shadow-sm backdrop-blur sm:grid-cols-3">
            <div>
              <p className="text-2xl font-semibold text-foreground">1 place</p>
              <p className="mt-1 text-sm text-muted-foreground">for every receipt</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-foreground">Fast</p>
              <p className="mt-1 text-sm text-muted-foreground">upload and search</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-foreground">Export-ready</p>
              <p className="mt-1 text-sm text-muted-foreground">for taxes & claims</p>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FEATURES ===== */}
      <section className="border-t border-border px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Built for real-world receipt chaos
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Whether it’s business expenses, personal budgeting, or reimbursements — keep
              everything clean and easy to prove.
            </p>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: '📥',
                title: 'Quick receipt upload',
                desc: 'Capture receipts in seconds and keep them safely stored.',
              },
              {
                icon: '🗂️',
                title: 'Organization that makes sense',
                desc: 'Sort by category so reporting is painless later.',
              },
              {
                icon: '🔎',
                title: 'Find any receipt fast',
                desc: 'Search and filter by vendor, date, category, and amount.',
              },
              {
                icon: '📊',
                title: 'Track spending clearly',
                desc: 'See spending patterns and totals across time periods.',
              },
              {
                icon: '⬇️',
                title: 'Export clean reports',
                desc: 'Download summaries for accountants, taxes, audits, and claims.',
              },
              {
                icon: '🔐',
                title: 'Private and secure',
                desc: 'Designed to protect your data and keep things trustworthy.',
              },
            ].map((f) => (
              <div
                key={f.title}
                className="group relative rounded-2xl border border-border bg-background/70 p-6 shadow-sm backdrop-blur transition-all hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-2xl ring-1 ring-primary/10">
                    {f.icon}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">{f.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{f.desc}</p>
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-transparent transition-all group-hover:ring-primary/10" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Use-cases / Trust ===== */}
      <section className="border-t border-border bg-muted/20 px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Great for taxes, reimbursements, and budgeting
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Stay ready for tax season and expense claims with exports that make sense to humans.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  { label: 'Freelancers', value: 'Track deductible expenses' },
                  { label: 'Small businesses', value: 'Keep audit-ready records' },
                  { label: 'Employees', value: 'Submit reimbursements faster' },
                  { label: 'Families', value: 'Budget with less guesswork' },
                ].map((x) => (
                  <div
                    key={x.label}
                    className="rounded-2xl border border-border bg-background/70 p-5 shadow-sm"
                  >
                    <p className="text-sm font-semibold text-foreground">{x.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{x.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-background/70 p-8 shadow-lg backdrop-blur">
              <h3 className="text-base font-semibold text-foreground">
                What you can do immediately
              </h3>
              <ul className="mt-5 space-y-3">
                <CheckItem>Upload receipts and keep them organized</CheckItem>
                <CheckItem>Track totals by category and date range</CheckItem>
                <CheckItem>Export reports for taxes and reimbursements</CheckItem>
              </ul>

              <div className="mt-8 rounded-xl border border-border bg-muted/30 p-5">
                <p className="text-sm font-medium text-foreground">Tip</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Upload receipts as you go — you’ll never scramble at month-end again.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FINAL CTA ===== */}
      <section className="border-t border-border px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-r from-primary/15 via-background to-primary/10 p-10 shadow-xl sm:p-14">
            {/* CTA glow */}
            <div className="pointer-events-none absolute -right-24 -top-24 h-[320px] w-[320px] rounded-full bg-primary/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -left-28 h-[360px] w-[360px] rounded-full bg-primary/15 blur-3xl" />

            <div className="relative z-10 grid gap-10 lg:grid-cols-2 lg:items-center">
              <div>
                <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  Ready to stop losing receipts?
                </h2>
                <p className="mt-4 text-lg text-muted-foreground">
                  Start organizing today — upload receipts, track spending, and export reports
                  whenever you need them.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
                <Link
                  href="/signup"
                  className="group inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-7 py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
                >
                  Upload Receipt
                  <span className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>

                <Link
                  href="/pricing"
                  className="inline-flex items-center justify-center rounded-xl border border-border bg-background/70 px-7 py-3 text-sm font-medium text-foreground shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-muted"
                >
                  View Pricing
                </Link>
              </div>
            </div>

            <div className="relative z-10 mt-8 text-sm text-muted-foreground">
              Works beautifully on desktop and mobile.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

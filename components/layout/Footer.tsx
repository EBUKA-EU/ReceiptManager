// =============================================================================
// FOOTER COMPONENT
// =============================================================================
// The footer displayed at the bottom of every page.
//
// STUDENT: Update this component with your app's information:
//   - Replace [Your App Name] with your actual app name
//   - Update navigation links to match your routes
//   - Replace social media placeholder links with real URLs
//   - Add any additional sections relevant to your product
// =============================================================================

import Link from 'next/link';

function SocialIconButton({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background/70 text-muted-foreground shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-muted hover:text-foreground"
    >
      {children}
    </a>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-border bg-gradient-to-b from-background to-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Top Section */}
        <div className="grid grid-cols-1 gap-12 text-center md:grid-cols-4 md:text-left">
          {/* Brand */}
          <div className="md:col-span-1">
            <h3 className="text-base font-semibold text-foreground">[Your App Name]</h3>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              [Your app tagline or short description goes here. Explain what your product does in
              one or two sentences.]
            </p>

            {/* Social icons */}
            <div className="mt-6 flex justify-center gap-3 md:justify-start">
              <SocialIconButton href="https://twitter.com" label="Twitter / X">
                {/* X */}
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M18.9 2H22l-6.8 7.8L23 22h-6.5l-5.1-6.5L5.8 22H2l7.3-8.4L1 2h6.7l4.6 5.9L18.9 2zm-1.1 18h1.8L6.7 3.9H4.8L17.8 20z" />
                </svg>
              </SocialIconButton>

              <SocialIconButton href="https://github.com" label="GitHub">
                {/* GitHub */}
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M12 2a10 10 0 00-3.162 19.488c.5.092.683-.217.683-.482 0-.237-.009-.866-.013-1.7-2.782.605-3.369-1.342-3.369-1.342-.455-1.156-1.111-1.465-1.111-1.465-.909-.621.069-.609.069-.609 1.004.07 1.532 1.032 1.532 1.032.893 1.53 2.343 1.088 2.915.832.091-.647.35-1.089.636-1.339-2.221-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.03-2.683-.103-.253-.446-1.27.098-2.646 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.748-1.025 2.748-1.025.546 1.376.203 2.393.1 2.646.64.699 1.028 1.592 1.028 2.683 0 3.842-2.338 4.687-4.566 4.936.359.309.679.919.679 1.852 0 1.336-.012 2.413-.012 2.741 0 .267.18.578.688.48A10 10 0 0012 2z"
                    clipRule="evenodd"
                  />
                </svg>
              </SocialIconButton>

              <SocialIconButton href="https://linkedin.com" label="LinkedIn">
                {/* LinkedIn */}
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M20.447 20.452H17.21v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.0V9h3.112v1.561h.045c.433-.82 1.494-1.685 3.073-1.685 3.287 0 3.893 2.164 3.893 4.977v6.599zM5.337 7.433a1.817 1.817 0 110-3.633 1.817 1.817 0 010 3.633zM6.956 20.452H3.716V9h3.24v11.452z" />
                </svg>
              </SocialIconButton>
            </div>
          </div>

          {/* Product */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Product
            </h4>

            {/* Mobile: wrap + centered | Desktop: stacked */}
            <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 md:flex-col md:items-start md:gap-3">
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/pricing"
              >
                Pricing
              </Link>
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/about"
              >
                About
              </Link>
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/contact"
              >
                Contact
              </Link>
            </div>
          </div>

          {/* Resources */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Resources
            </h4>

            <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 md:flex-col md:items-start md:gap-3">
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/dashboard"
              >
                Dashboard
              </Link>
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/login"
              >
                Log in
              </Link>
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/signup"
              >
                Sign up
              </Link>
            </div>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Support
            </h4>

            <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 md:flex-col md:items-start md:gap-3">
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/contact"
              >
                Help & Support
              </Link>
              <Link
                className="text-sm text-muted-foreground transition hover:text-foreground"
                href="/pricing"
              >
                Plans
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 border-t border-border pt-6 text-center md:flex md:items-center md:justify-between md:text-left">
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} [Your App Name]. All rights reserved.
          </p>

          {/* Mobile: wrap + centered | Desktop: inline right */}
          <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 md:mt-0 md:justify-end">
            <Link
              className="text-sm text-muted-foreground transition hover:text-foreground"
              href="/privacy"
            >
              Privacy
            </Link>
            <Link
              className="text-sm text-muted-foreground transition hover:text-foreground"
              href="/terms"
            >
              Terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

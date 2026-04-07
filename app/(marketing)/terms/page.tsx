import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms and conditions governing the use of Receipt Manager.',
  openGraph: {
    title: 'Terms of Service',
    description: 'Terms and conditions governing the use of Receipt Manager.',
  },
};

export default function TermsPage() {
  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Terms of Service
        </h1>
        <p className="mt-4 text-muted-foreground">Last updated: March 4, 2025</p>

        <div className="mt-12 space-y-10 text-foreground">
          <section>
            <h2 className="text-xl font-semibold text-foreground">1. Acceptance of Terms</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              By accessing or using Receipt Manager, you agree to be bound by these Terms of
              Service. If you do not agree to these terms, please do not use the service. We may
              update these terms from time to time; continued use of the service after changes
              constitutes acceptance of the revised terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">2. Description of Service</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Receipt Manager is a web-based application that helps you upload, organize, and manage
              receipts and expense data. The service is provided &quot;as is&quot; and we strive to
              maintain availability and reliability but do not guarantee uninterrupted access.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">3. Account Responsibilities</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              You are responsible for maintaining the confidentiality of your account credentials
              and for all activity that occurs under your account. You must provide accurate
              information when registering and promptly update it if it changes. You must not share
              your account with others or use the service for any unlawful purpose. If you suspect
              unauthorized access, notify us immediately.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">4. Acceptable Use</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              You agree to use Receipt Manager only for lawful purposes. You must not:
            </p>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>
                Upload content that infringes on others&apos; intellectual property or privacy.
              </li>
              <li>Use the service for fraud, money laundering, or other illegal activities.</li>
              <li>
                Attempt to gain unauthorized access to our systems or other users&apos; accounts.
              </li>
              <li>Interfere with or disrupt the service or its infrastructure.</li>
            </ul>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We reserve the right to suspend or terminate accounts that violate these terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">5. Limitation of Liability</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              To the fullest extent permitted by law, Receipt Manager and its operators shall not be
              liable for any indirect, incidental, special, consequential, or punitive damages,
              including loss of data, profits, or business opportunities, arising from your use of
              the service. Our total liability for any claims related to the service shall not
              exceed the amount you paid for the service in the twelve months preceding the claim,
              or one hundred dollars if you have not paid. Some jurisdictions do not allow the
              exclusion of certain warranties or limitations of liability, so some of the above may
              not apply to you.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">6. Contact</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              For questions about these Terms of Service, please contact us through the Contact
              page.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

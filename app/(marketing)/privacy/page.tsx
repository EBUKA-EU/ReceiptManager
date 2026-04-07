import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Receipt Manager collects, uses, and protects your personal information.',
  openGraph: {
    title: 'Privacy Policy',
    description: 'How Receipt Manager collects, uses, and protects your personal information.',
  },
};

export default function PrivacyPage() {
  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Privacy Policy
        </h1>
        <p className="mt-4 text-muted-foreground">Last updated: March 4, 2025</p>

        <div className="mt-12 space-y-10 text-foreground">
          <section>
            <h2 className="text-xl font-semibold text-foreground">Introduction</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Receipt Manager (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) is committed to
              protecting your privacy. This Privacy Policy explains what data we collect, why we
              collect it, how we use and protect it, and your rights regarding your personal
              information. By using Receipt Manager, you agree to the practices described in this
              policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Information We Collect</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We collect the following types of information when you use Receipt Manager:
            </p>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>
                <strong className="text-foreground">Account data:</strong> Email address, password
                (securely hashed by our authentication provider; we never store plaintext
                passwords), and profile information such as your name when you create an account.
              </li>
              <li>
                <strong className="text-foreground">Receipt data:</strong> Receipt images or PDFs
                you upload, along with metadata (merchant name, amount, date, category, notes) that
                you provide.
              </li>
              <li>
                <strong className="text-foreground">Usage data:</strong> How you interact with the
                service (e.g., pages visited, features used) to improve the product.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Why We Collect This Data</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We use your data to provide, maintain, and improve Receipt Manager. Specifically, we
              use it to:
            </p>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>Create and secure your account and authenticate you.</li>
              <li>Store, organize, and display your receipts and expense data.</li>
              <li>Understand how the service is used so we can improve features and usability.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">How We Store and Protect Data</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Your data is stored using Supabase, a secure cloud platform. We use industry-standard
              measures including encryption in transit and at rest, access controls, and regular
              security practices. Receipt images and files are stored in private storage that is
              only accessible to you. We do not sell your data.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Third-Party Sharing</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We do not sell, rent, or trade your personal information to third parties. We may
              share data only with service providers (such as Supabase for hosting and
              authentication) that help us run Receipt Manager, and only to the extent necessary for
              them to perform their services. These providers are contractually required to protect
              your data and use it solely for the purposes we specify.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Your Rights</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              You have the right to access, correct, or delete your personal data. You can update
              your profile and delete receipts at any time from your account. To request deletion of
              your account and associated data, please contact us. If you are in the EU, UK, or
              other regions with data protection laws, you may also have additional rights such as
              data portability and the right to object to certain processing.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Contact Us</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              If you have questions about this Privacy Policy or how we handle your data, please
              contact us through the Contact page.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

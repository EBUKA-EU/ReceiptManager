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
        <p className="mt-4 text-muted-foreground">Last updated: December 30, 2026</p>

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
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>
                <strong className="text-foreground">Account data:</strong> Your name, email address
                and password. Supabase, our sign-in provider, stores the password in hashed form, so
                we never see it.
              </li>
              <li>
                <strong className="text-foreground">Receipt data:</strong> The receipt images and
                PDFs you upload, and their details: merchant, amount, currency, date, category and
                notes.
              </li>
              <li>
                <strong className="text-foreground">Receipt check results:</strong> Whether a file
                was accepted as a receipt, the reason, and the merchant, amount and date that were
                read from it.
              </li>
              <li>
                <strong className="text-foreground">Contact messages:</strong> The name, email
                address and message you send us, with your IP address and browser type, which help
                us stop spam.
              </li>
              <li>
                <strong className="text-foreground">Chat questions:</strong> What you type to our
                assistants, used to answer you. We do not save your conversations in our database.
              </li>
              <li>
                <strong className="text-foreground">Technical data:</strong> Your IP address is used
                for a short time to limit how often visitors can use the public assistant. Our
                hosting provider also keeps standard server logs.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">How We Use It</h2>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>Create your account, sign you in and keep it secure.</li>
              <li>Store, organize, total and export your receipts.</li>
              <li>Check that uploaded files are receipts, and answer your questions.</li>
              <li>Reply to your messages, apply plan limits and prevent abuse.</li>
            </ul>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We do not sell your personal information or use it for advertising.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">
              Automated Checks and Assistants
            </h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Receipt files you upload may be sent to Amazon Bedrock, an artificial intelligence
              service from Amazon Web Services, to check that they are receipts. When you use the
              dashboard assistant, your question and a summary of your spending, plan and recent
              receipts are sent to the same service. This processing takes place in the United
              States.
            </p>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              These tools can make mistakes. Check important details yourself, and contact us if a
              genuine receipt is refused. The text scan that fills in the upload form runs in your
              own browser.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Who We Share It With</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We share data only with the companies that help us run Receipt Manager:
            </p>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>
                <strong className="text-foreground">Supabase:</strong> database, sign-in, account
                emails and file storage.
              </li>
              <li>
                <strong className="text-foreground">Vercel:</strong> website hosting and server
                logs.
              </li>
              <li>
                <strong className="text-foreground">Amazon Web Services:</strong> the automated
                checks and assistants described above.
              </li>
              <li>
                <strong className="text-foreground">Stripe:</strong> payments, if you buy a paid
                plan. We do not store your card number.
              </li>
            </ul>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Your data may be processed outside your province or country, including in the United
              States.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Who Can See Your Receipts</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Other users cannot see your receipts. Our administrators can see receipt details,
              account details and receipt check results so they can support users and prevent
              misuse. Actions such as removing a receipt are recorded.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Cookies and Browser Storage</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              We use cookies to keep you signed in, remember your sign-in choice and sign you out
              after a period of inactivity. Your browser also remembers your light or dark theme and
              the waiting time after you send a contact message. We do not use advertising or
              tracking cookies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">How Long We Keep It</h2>
            <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
              <li>
                <strong className="text-foreground">Receipts:</strong> until you delete them or your
                account. If an administrator removes a receipt, only they can restore it, and it is
                kept until your account is deleted. We keep a count of past uploads to apply plan
                limits.
              </li>
              <li>
                <strong className="text-foreground">Receipt check results:</strong> about 90 days,
                or until you delete your account.
              </li>
              <li>
                <strong className="text-foreground">Contact messages:</strong> deleted automatically
                12 months after you send them. Deleting your account does not remove them sooner,
                but you can ask us to.
              </li>
              <li>
                <strong className="text-foreground">Administrator records:</strong> a record of
                actions taken by administrators may be kept after an account is deleted.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Your Choices and Rights</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              You can view and correct your details, export your receipts, delete a receipt, or
              permanently delete your account from your dashboard. Depending on where you live, you
              may have other rights, such as asking for a copy of your data or objecting to how it
              is used. Contact us to make a request.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Security</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">
              Connections to Receipt Manager are encrypted, receipt files are kept in private
              storage, and database rules limit each user to their own receipts. No online service
              can promise complete security.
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

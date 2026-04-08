import type { Metadata } from 'next';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getTeamMembers } from '@/lib/dashboard/team-queries';
import Image from 'next/image';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Learn about Receipt Manager — the simple way to upload, organize, and manage receipts for everyone. Built to help you stay ready for tax returns and beyond.',
  openGraph: {
    title: 'About',
    description:
      'Learn about Receipt Manager — the simple way to upload, organize, and manage receipts for everyone. Built to help you stay ready for tax returns and beyond.',
  },
};

export default async function AboutPage() {
  let teamMembers: Awaited<ReturnType<typeof getTeamMembers>> = [];
  let teamError = false;

  try {
    const supabase = await createServerSupabaseClient();
    teamMembers = await getTeamMembers(supabase);
  } catch {
    teamError = true;
  }

  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* --- Mission / Vision --- */}
        <section className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl">
            About Receipt Manager
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            Receipt Manager helps you stop losing receipts. Upload, categorize, and store your
            receipts in one place so you can find them when you need them — for expenses, taxes, or
            reimbursements.
          </p>
        </section>

        {/* --- What We Do --- */}
        <section className="mt-20">
          <h2 className="text-2xl font-bold text-foreground">What We Do</h2>
          <p className="mt-6 text-muted-foreground leading-relaxed">
            Receipt Manager is a simple, web-based tool for tracking receipts and expenses. You can
            upload receipt images or PDFs, add details like merchant name, amount, and category, and
            keep everything organized in your personal dashboard. No more shoeboxes full of crumpled
            receipts or searching through old emails — your receipts are stored securely and easy to
            find.
          </p>
        </section>

        {/* --- Who It's For --- */}
        <section className="mt-20">
          <h2 className="text-2xl font-bold text-foreground">Who It&apos;s For</h2>
          <p className="mt-6 text-muted-foreground leading-relaxed">
            Receipt Manager is for everyone. Whether you need to track personal spending, organize
            business expenses, keep warranty proof, or prepare for tax season, your receipts stay in
            one place, easy to find whenever you need them.
          </p>
        </section>

        {/* --- Our Goal --- */}
        <section className="mt-20">
          <h2 className="text-2xl font-bold text-foreground">Our Goal</h2>
          <p className="mt-6 text-muted-foreground leading-relaxed">
            Our goal is simple: make receipt tracking and organization effortless for everyone. We
            believe no one should waste time hunting for a receipt when it matters. Receipt Manager
            gives you a single place to store and manage receipts, so you can focus on what you do
            best.
          </p>
        </section>

        {/* --- Meet the Team --- */}
        <section className="mt-20">
          <h2 className="text-center text-2xl font-bold text-foreground">Meet the Team</h2>
          <p className="mt-4 text-center text-muted-foreground">
            The people building Receipt Manager to simplify receipt tracking for everyone.
          </p>

          {teamError ? (
            <p className="mt-12 text-center text-sm text-destructive">
              Unable to load team members. Please try again later.
            </p>
          ) : teamMembers.length === 0 ? (
            <p className="mt-12 text-center text-sm text-muted-foreground">
              Team information coming soon.
            </p>
          ) : (
            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {teamMembers.map((member) => (
                <div key={member.id} className="rounded-xl border border-border p-6 text-center">
                  {member.avatar_url ? (
                    <Image
                      src={member.avatar_url}
                      alt={`${member.display_name}'s avatar`}
                      width={80}
                      height={80}
                      className="mx-auto h-20 w-20 rounded-full object-cover"
                      unoptimized
                    />
                  ) : (
                    <div
                      className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-muted text-2xl"
                      aria-hidden="true"
                    >
                      👤
                    </div>
                  )}
                  <h3 className="mt-4 text-lg font-semibold text-foreground">
                    {member.display_name}
                  </h3>
                  <p className="text-sm font-medium text-primary">{member.title}</p>
                  {member.bio && <p className="mt-2 text-sm text-muted-foreground">{member.bio}</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

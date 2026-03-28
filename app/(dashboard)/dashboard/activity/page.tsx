import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getUserActivityFeed } from '@/lib/dashboard/user-queries';
import EmptyState from '@/components/dashboard/EmptyState';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'My Activities',
  description: 'View your full activity history.',
};

function formatRelativeTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const diffMs = Date.now() - parsed.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 1) return 'just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return diffMonths < 12 ? `${diffMonths}mo ago` : `${Math.floor(diffMonths / 12)}y ago`;
}

export default async function DashboardActivityPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const activityFeed = await getUserActivityFeed(supabase, user.id);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <PageHeader
          title="My Activities"
          description="Your account activity, including sign-up and receipt uploads."
        />

        <SectionCard title="Activity History">
          {activityFeed.length > 0 ? (
            <ul className="space-y-3">
              {activityFeed.map((activity) => (
                <li
                  key={activity.id}
                  className="flex items-center gap-4 rounded-lg bg-muted/50 p-4"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm">
                    {activity.type === 'signup' ? '👤' : '🧾'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{activity.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatRelativeTime(activity.timestamp)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState message="No activity recorded yet." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

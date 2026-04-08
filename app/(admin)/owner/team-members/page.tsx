import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth/guards';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import TeamMemberManagement from '@/components/admin/TeamMemberManagement';

export const metadata: Metadata = {
  title: 'Team Members',
  description: 'Manage team member profiles displayed on the About page.',
  openGraph: {
    title: 'Team Members',
    description: 'Manage team member profiles displayed on the About page.',
  },
};

export default async function TeamMembersPage() {
  await requireOwner('/owner/team-members');

  const supabase = await createServerSupabaseClient();
  const { data: members } = await supabase
    .from('team_members')
    .select('*')
    .order('display_order', { ascending: true });

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Team Members
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the team member profiles shown on the About page.
          </p>
        </div>

        <TeamMemberManagement initialMembers={members ?? []} />
      </div>
    </div>
  );
}

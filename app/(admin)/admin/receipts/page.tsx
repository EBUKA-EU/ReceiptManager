import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptModerationList, {
  type ModerationReceipt,
} from '@/components/admin/ReceiptModerationList';
import PageHeader from '@/components/dashboard/PageHeader';
import SectionCard from '@/components/dashboard/SectionCard';

export const metadata: Metadata = {
  title: 'Receipt Moderation — Admin',
  description: 'Review and moderate all receipts across the platform.',
};

export default async function AdminReceiptsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/receipts');
  }

  const userRole = await resolveUserRole(supabase, user);

  if (!isAdminOrOwner(userRole)) {
    redirect('/dashboard');
  }

  // Fetch all receipts including soft-deleted for moderation
  const { data: receipts } = await supabase
    .from('receipts')
    .select(
      'id, user_id, merchant_name, amount, currency, category, purchased_at, created_at, deleted_at, deleted_by, delete_reason'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  // Resolve owner names
  const ownerIds = [...new Set((receipts ?? []).map((r) => r.user_id))];
  const { data: owners } = ownerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', ownerIds)
    : { data: [] };

  const ownerNameById = Object.fromEntries(
    (owners ?? []).map((p) => [p.id, p.full_name?.trim() || 'Unnamed user'])
  );

  const moderationReceipts: ModerationReceipt[] = (receipts ?? []).map((r) => ({
    ...r,
    owner_name: ownerNameById[r.user_id] ?? 'Unknown',
  }));

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <PageHeader
          title="Receipt Moderation"
          description="Review, soft-delete, or restore receipts across the platform."
        />
        <SectionCard title="All Receipts">
          <ReceiptModerationList initialReceipts={moderationReceipts} />
        </SectionCard>
      </div>
    </div>
  );
}

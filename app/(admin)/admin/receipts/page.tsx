import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptModerationList, {
  type ModerationReceipt,
} from '@/components/admin/ReceiptModerationList';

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
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Receipt Moderation</h1>
            <p className="mt-2 text-muted-foreground">
              Review, soft-delete, or restore receipts across the platform.
            </p>
          </div>
          <Link
            href="/admin/dashboard"
            className="rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/80"
          >
            &larr; Back to Dashboard
          </Link>
          {userRole === 'owner' && (
            <Link
              href="/owner/dashboard"
              className="rounded-lg border border-primary bg-background px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              Owner Dashboard
            </Link>
          )}
        </div>

        <div className="mt-8 rounded-xl border border-border bg-background p-6">
          <ReceiptModerationList initialReceipts={moderationReceipts} />
        </div>
      </div>
    </div>
  );
}

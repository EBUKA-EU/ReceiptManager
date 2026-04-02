import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReceiptText, RefreshCw, Trash2 } from 'lucide-react';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptModerationList, {
  type ModerationReceipt,
} from '@/components/admin/ReceiptModerationList';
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

  const activeReceiptsCount = moderationReceipts.filter((receipt) => !receipt.deleted_at).length;
  const deletedReceiptsCount = moderationReceipts.filter((receipt) => !!receipt.deleted_at).length;

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/12 via-background to-muted/40 p-6 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />

          <div className="relative flex flex-col items-center gap-4 text-center sm:items-start sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur">
              <ReceiptText className="h-3.5 w-3.5 text-primary" />
              Receipt Moderation
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Moderate every receipt with
                <span className="block bg-gradient-to-r from-foreground via-foreground to-primary bg-clip-text text-transparent">
                  faster triage and cleaner recovery paths.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-6 text-muted-foreground sm:mx-0 sm:text-base">
                Review submissions, verify owners, soft-delete invalid entries, and restore records
                when moderation decisions change.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <ReceiptText className="h-4 w-4 text-primary" />
                <span>{moderationReceipts.length} receipts reviewed here</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <RefreshCw className="h-4 w-4 text-primary" />
                <span>{activeReceiptsCount} active</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background/85 px-4 py-2 text-sm text-foreground shadow-sm backdrop-blur">
                <Trash2 className="h-4 w-4 text-primary" />
                <span>{deletedReceiptsCount} soft deleted</span>
              </div>
            </div>
          </div>
        </section>

        <SectionCard
          title="All Receipts"
          description="Switch between active and deleted entries, then take moderation actions without losing context."
        >
          <ReceiptModerationList initialReceipts={moderationReceipts} />
        </SectionCard>
      </div>
    </div>
  );
}

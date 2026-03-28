import type { SupabaseClient } from '@supabase/supabase-js';

type AuditLogTargetRow = {
  id: string;
  target_type: string;
  target_id: string;
  target_name: string | null;
  actor_name?: string | null;
};

export async function resolveAuditLogTargets<T extends AuditLogTargetRow>(
  supabase: SupabaseClient,
  auditLogs: T[]
): Promise<T[]> {
  if (auditLogs.length === 0) {
    return auditLogs;
  }

  const profileTargetIds = auditLogs
    .filter(
      (log) =>
        (log.target_type === 'user' || log.target_type === 'profile') && log.target_id !== 'n/a'
    )
    .map((log) => log.target_id);

  const receiptTargetIds = auditLogs
    .filter((log) => log.target_type === 'receipt' && log.target_id !== 'n/a')
    .map((log) => log.target_id);

  const [{ data: profileTargets }, { data: receiptTargets }] = await Promise.all([
    profileTargetIds.length
      ? supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', [...new Set(profileTargetIds)])
      : Promise.resolve({ data: [] }),
    receiptTargetIds.length
      ? supabase
          .from('receipts')
          .select('id, user_id')
          .in('id', [...new Set(receiptTargetIds)])
      : Promise.resolve({ data: [] }),
  ]);

  const receiptOwnerIds = [...new Set((receiptTargets ?? []).map((receipt) => receipt.user_id))];
  const { data: receiptOwners } = receiptOwnerIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', receiptOwnerIds)
    : { data: [] };

  const profileNameById = new Map(
    (profileTargets ?? []).map((profile) => [
      profile.id,
      profile.full_name?.trim() || 'Unnamed user',
    ])
  );
  const receiptOwnerByReceiptId = new Map(
    (receiptTargets ?? []).map((receipt) => [receipt.id, receipt.user_id])
  );
  const receiptOwnerNameById = new Map(
    (receiptOwners ?? []).map((profile) => [
      profile.id,
      profile.full_name?.trim() || 'Unnamed user',
    ])
  );

  return auditLogs.map((log) => {
    if (log.target_type === 'receipt') {
      if (log.target_id === 'n/a') {
        return { ...log, target_name: log.actor_name?.trim() || log.target_name || 'Current user' };
      }

      const receiptOwnerId = receiptOwnerByReceiptId.get(log.target_id);
      const receiptOwnerName = receiptOwnerId ? receiptOwnerNameById.get(receiptOwnerId) : null;
      return { ...log, target_name: receiptOwnerName || log.target_name };
    }

    if (log.target_type === 'user' || log.target_type === 'profile') {
      return { ...log, target_name: profileNameById.get(log.target_id) || log.target_name };
    }

    return log;
  });
}

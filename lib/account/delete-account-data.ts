import type Stripe from 'stripe';

/** Storage buckets that keep a folder per user, named after the user id. */
export const USER_STORAGE_BUCKETS = ['receipts-private', 'avatars'] as const;

const LIST_PAGE_SIZE = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Stripe statuses after which a subscription can no longer charge the customer. */
const ENDED_STATUSES = new Set<Stripe.Subscription.Status>(['canceled', 'incomplete_expired']);

function isMissingStripeResource(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'resource_missing'
  );
}

/**
 * Cancels a Stripe subscription immediately so a deleted account is never
 * charged again. Subscriptions that no longer exist or have already ended are
 * skipped. Any other Stripe error is thrown, so the caller can stop the
 * account deletion instead of leaving a live subscription behind.
 */
export async function cancelSubscriptionForDeletedAccount(
  stripe: Pick<Stripe, 'subscriptions'>,
  subscriptionId: string
): Promise<'canceled' | 'already_ended'> {
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

    if (ENDED_STATUSES.has(subscription.status)) {
      return 'already_ended';
    }

    await stripe.subscriptions.cancel(subscriptionId);
    return 'canceled';
  } catch (error) {
    if (isMissingStripeResource(error)) {
      return 'already_ended';
    }
    throw error;
  }
}

type StorageFolderClient = {
  from(bucket: string): {
    list(
      path: string,
      options: { limit: number; offset: number }
    ): Promise<{ data: { name: string; id: string | null }[] | null; error: unknown }>;
    remove(paths: string[]): Promise<{ error: unknown }>;
  };
};

/**
 * Deletes every file in `{userId}/` of each user bucket. Returns the buckets
 * that could not be fully cleaned so the caller can log them.
 */
export async function removeUserStorageFolders(
  storage: StorageFolderClient,
  userId: string
): Promise<string[]> {
  // Never let an unexpected id widen the folder being emptied.
  if (!UUID_PATTERN.test(userId)) {
    throw new Error('Refusing to remove storage for an invalid user id.');
  }

  const failedBuckets: string[] = [];

  for (const bucket of USER_STORAGE_BUCKETS) {
    try {
      const paths: string[] = [];

      for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
        const { data, error } = await storage
          .from(bucket)
          .list(userId, { limit: LIST_PAGE_SIZE, offset });

        if (error) throw error;

        // Entries without an id are sub-folders, which the app never creates.
        for (const entry of data ?? []) {
          if (entry.id) paths.push(`${userId}/${entry.name}`);
        }

        if (!data || data.length < LIST_PAGE_SIZE) break;
      }

      for (let i = 0; i < paths.length; i += LIST_PAGE_SIZE) {
        const { error } = await storage.from(bucket).remove(paths.slice(i, i + LIST_PAGE_SIZE));
        if (error) throw error;
      }
    } catch (error) {
      console.error(`Failed to remove ${bucket} files for deleted user:`, error);
      failedBuckets.push(bucket);
    }
  }

  return failedBuckets;
}

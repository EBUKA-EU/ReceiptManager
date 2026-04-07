import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import ReceiptPdfPreviewClient from '@/components/receipts/ReceiptPdfPreviewClient';

const RECEIPTS_BUCKET = 'receipts-private';

type ReceiptDetailsPageProps = {
  params: Promise<{
    receiptId: string;
  }>;
};

export async function generateMetadata({ params }: ReceiptDetailsPageProps): Promise<Metadata> {
  const { receiptId } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { title: 'Receipt Details', description: 'Sign in to view receipt details.' };
  }

  const { data: receipt } = await supabase
    .from('receipts')
    .select('merchant_name, amount, currency, purchased_at')
    .eq('id', receiptId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  if (!receipt) {
    return { title: 'Receipt Not Found', description: 'This receipt does not exist.' };
  }

  const title = `Receipt — ${receipt.merchant_name}`;
  const description = `${receipt.merchant_name} receipt for ${new Intl.NumberFormat('en-US', { style: 'currency', currency: receipt.currency || 'USD' }).format(receipt.amount)} on ${receipt.purchased_at}.`;

  return {
    title,
    description,
    openGraph: { title, description },
  };
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(amount);
}

function formatDate(value: string) {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return value;

  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatPurchasedDate(value: string) {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return value;

  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(
    parsed.getUTCDate()
  ).padStart(2, '0')}`;
}

function isPdfFile(path: string) {
  return path.toLowerCase().endsWith('.pdf');
}

export default async function ReceiptDetailsPage({ params }: ReceiptDetailsPageProps) {
  // Resolve dynamic segment for /dashboard/receipts/[receiptId].
  const { receiptId } = await params;

  // Use server Supabase client for auth-protected read + storage signed URLs.
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Read only the current user's target receipt.
  const { data: receipt, error } = await supabase
    .from('receipts')
    .select(
      'id, merchant_name, amount, currency, category, purchased_at, notes, receipt_image_url, created_at'
    )
    .eq('id', receiptId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !receipt) {
    notFound();
  }

  let previewUrl: string | null = null;
  let downloadUrl: string | null = null;
  let fileAccessError: string | null = null;

  if (receipt.receipt_image_url) {
    // Generate short-lived signed URL for secure in-app viewing.
    const { data: previewData, error: previewError } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .createSignedUrl(receipt.receipt_image_url, 60 * 10);

    if (previewError || !previewData?.signedUrl) {
      fileAccessError = 'Could not open the receipt file preview.';
    } else {
      previewUrl = previewData.signedUrl;

      // Generate a separate signed URL with download disposition.
      const { data: downloadData, error: downloadError } = await supabase.storage
        .from(RECEIPTS_BUCKET)
        .createSignedUrl(receipt.receipt_image_url, 60 * 10, {
          download: true,
        });

      if (downloadError || !downloadData?.signedUrl) {
        fileAccessError = 'Could not generate receipt download link.';
      } else {
        downloadUrl = downloadData.signedUrl;
      }
    }
  }

  const showPdfPreview = Boolean(
    receipt.receipt_image_url && previewUrl && isPdfFile(receipt.receipt_image_url)
  );

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Receipt Details</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              View receipt information and access the uploaded document.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/receipts"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              Back to Receipts
            </Link>
            <Link
              href={`/dashboard/receipts/${receipt.id}/edit`}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Edit receipt
            </Link>
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-border bg-background p-6">
          <h2 className="text-lg font-semibold text-foreground">Receipt Information</h2>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Merchant
              </dt>
              <dd className="mt-1 text-sm text-foreground">{receipt.merchant_name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Amount
              </dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {formatAmount(receipt.amount, receipt.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Category
              </dt>
              <dd className="mt-1 text-sm text-foreground">{receipt.category ?? 'Other'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Purchase Date
              </dt>
              <dd className="mt-1 text-sm text-foreground">
                {formatPurchasedDate(receipt.purchased_at)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Added On
              </dt>
              <dd className="mt-1 text-sm text-foreground">{formatDate(receipt.created_at)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Notes
              </dt>
              <dd className="mt-1 text-sm text-foreground">
                {receipt.notes?.trim() || 'No notes'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="mt-6 rounded-xl border border-border bg-background p-6">
          <h2 className="text-lg font-semibold text-foreground">Receipt Document</h2>

          {!receipt.receipt_image_url && (
            <p className="mt-3 text-sm text-red-700">No receipt file found for this record.</p>
          )}

          {fileAccessError && <p className="mt-3 text-sm text-red-700">{fileAccessError}</p>}

          {previewUrl && !showPdfPreview && (
            <div className="mt-4 overflow-hidden rounded-lg border border-border bg-muted/20 p-2">
              <Image
                src={previewUrl}
                alt={`Receipt from ${receipt.merchant_name}`}
                width={800}
                height={600}
                unoptimized
                className="max-h-[480px] h-auto w-full rounded object-contain"
              />
            </div>
          )}

          {previewUrl && showPdfPreview && (
            <div className="mt-4">
              <ReceiptPdfPreviewClient url={previewUrl} />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Open file
              </a>
            )}
            {downloadUrl && (
              <a
                href={downloadUrl}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Download receipt
              </a>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

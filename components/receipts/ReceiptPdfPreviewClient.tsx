'use client';

import dynamic from 'next/dynamic';

const ReceiptPdfPreview = dynamic(() => import('@/components/receipts/ReceiptPdfPreview'), {
  ssr: false,
  loading: () => <p className="p-3 text-sm text-muted-foreground">Loading PDF preview...</p>,
});

export default function ReceiptPdfPreviewClient({ url }: { url: string }) {
  return <ReceiptPdfPreview url={url} />;
}

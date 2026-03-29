'use client';

import { useEffect, useRef, useState } from 'react';

type ReceiptPdfPreviewProps = { file: File; url?: never } | { url: string; file?: never };

export default function ReceiptPdfPreview({ file, url }: ReceiptPdfPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function renderPdf() {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        const pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs');
        (pdfjsLib as any).GlobalWorkerOptions.workerSrc =
          (pdfjsWorker as any).default ?? (pdfjsWorker as any);

        const arrayBuffer = url
          ? await fetch(url).then((r) => r.arrayBuffer())
          : await file!.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

        if (cancelled) return;

        setPageCount(pdf.numPages);

        const container = containerRef.current;
        if (!container) {
          if (!cancelled) {
            setError('Failed to render PDF preview: container not available.');
            setLoading(false);
          }
          return;
        }

        // Clear any previously rendered canvases (e.g. when file changes).
        container.innerHTML = '';

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) return;

          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.5 });

          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.className = 'mx-auto max-w-full rounded block';

          // Add a separator between pages.
          if (pageNum > 1) {
            const divider = document.createElement('div');
            divider.className = 'my-2 border-t border-border';
            container.appendChild(divider);
          }

          container.appendChild(canvas);

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render PDF.');
          setLoading(false);
        }
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
    };
  }, [file, url]);

  if (error) {
    return (
      <div className="w-full max-w-2xl rounded-lg border border-border bg-background p-3">
        <p className="p-2 text-xs text-red-600">PDF preview error: {error}</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl rounded-lg border border-border bg-background p-3">
      {loading && <p className="p-2 text-xs text-muted-foreground">Loading PDF preview...</p>}
      <div
        ref={containerRef}
        className={`max-h-[480px] overflow-y-auto rounded ${loading ? 'hidden' : 'block'}`}
      />
      {!loading && (
        <p className="mt-2 text-xs text-muted-foreground">
          {pageCount === 1 ? 'Showing 1 page.' : `Showing all ${pageCount} pages — scroll to view.`}
        </p>
      )}
    </div>
  );
}

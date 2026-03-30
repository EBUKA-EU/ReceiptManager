import Tesseract from 'tesseract.js';

/**
 * Extracts raw text from an uploaded receipt file (image or PDF) using
 * Tesseract.js entirely client-side — no file data leaves the browser.
 *
 * For PDFs, page 1 is rendered to a canvas via pdfjs-dist (already a
 * project dependency) at 2× scale before being passed to Tesseract so
 * that fine print on receipts is captured reliably.
 *
 * The worker is served from /tesseract-worker.min.js (copied to public/
 * via the postinstall script) to satisfy the CSP worker-src 'self' directive
 * and avoid loading anything from CDN.
 */

/** Shared options that point Tesseract at the locally-hosted worker and core.
 *
 * Setting corePath to a path that ends in ".js" causes the worker to load
 * that exact file instead of doing CDN-based feature detection, ensuring all
 * assets are served from the same origin and satisfy the CSP worker-src 'self'
 * directive. tesseract-core-simd-lstm.wasm.js is the best variant available
 * in tesseract.js-core v6 and works on all modern browsers.
 */
const TESSERACT_OPTIONS = {
  workerPath: '/tesseract-worker.min.js',
  // Point at the directory — the worker will pick the best variant
  // (relaxedsimd, simd, or fallback) based on browser capabilities.
  // All variants are served locally so no CDN requests are made.
  corePath: '/tesseract-core',
} as const;

export async function extractTextFromFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (file.type === 'application/pdf') {
    return extractTextFromPdf(file, onProgress);
  }
  return extractTextFromImage(file, onProgress);
}

async function extractTextFromImage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const result = await Tesseract.recognize(file, 'eng', {
    ...TESSERACT_OPTIONS,
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round((m.progress as number) * 100));
      }
    },
  });
  return result.data.text;
}

async function extractTextFromPdf(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  // Use pdfjs's built-in text-layer extraction. This reads the embedded text
  // directly from the PDF — no canvas rendering, no Tesseract, no dedicated
  // worker — so it cannot interfere with ReceiptPdfPreview.
  // Set workerSrc identically to ReceiptPdfPreview (same module import) so
  // the assignment is idempotent and both code paths agree on the URL.
  const pdfjs = await import('pdfjs-dist');
  // pdfjs v5 requires workerSrc to be a string URL.
  // The file is already served from public/ (configured there by project setup).
  (pdfjs as any).GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

  try {
    // Only page 1 — receipts are single-page
    const page = await pdf.getPage(1);
    const textContent = await page.getTextContent();
    onProgress?.(100);
    return textContent.items.map((item) => ('str' in item ? item.str : '')).join(' ');
  } finally {
    await pdf.destroy();
  }
}

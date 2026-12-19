import Tesseract from 'tesseract.js';
import { joinPdfTextItems } from '@/lib/ocr/pdf-text';

/**
 * Extracts raw text from an uploaded receipt file (image or PDF) entirely
 * client-side — no file data leaves the browser.
 *
 * For images, Tesseract.js is used to perform OCR in the browser.
 *
 * For PDFs, page 1 is parsed with pdfjs-dist and the embedded text layer
 * is read directly via getTextContent; no canvas rendering or Tesseract/OCR
 * is involved. This mirrors the ReceiptPdfPreview pipeline and avoids
 * any interaction between the two.
 *
 * The Tesseract worker is served from /tesseract-worker.min.js (copied to
 * public/ via the postinstall script) to satisfy the CSP worker-src 'self'
 * directive and avoid loading anything from a CDN.
 */

/** Shared options that point Tesseract at the locally-hosted worker and core.
 *
 * In tesseract.js v7, corePath is set to a directory that contains the
 * pre-bundled core variants. The worker will pick an appropriate variant
 * (for example, relaxedsimd, simd, or a fallback) based on browser
 * capabilities, and all required assets are served from the same origin.
 * This avoids any CDN access and ensures compatibility with a strict
 * CSP worker-src 'self' directive.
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
    return joinPdfTextItems(textContent.items);
  } finally {
    await pdf.destroy();
  }
}

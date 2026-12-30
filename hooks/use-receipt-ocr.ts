'use client';

import { useState, useCallback, useRef } from 'react';
import type { ParsedReceiptData } from '@/lib/ocr/parse-receipt-text';

interface UseReceiptOcrReturn {
  isProcessing: boolean;
  /** OCR scan progress 0–100 */
  progress: number;
  ocrError: string | null;
  extractedData: ParsedReceiptData | null;
  processFile: (file: File) => Promise<ParsedReceiptData | null>;
  resetOcr: () => void;
}

/**
 * Runs Tesseract.js OCR on an uploaded receipt file entirely in the browser.
 * Both modules are dynamically imported so the ~2 MB WASM bundle is only
 * fetched when the user actually selects a file.
 */
export function useReceiptOcr(): UseReceiptOcrReturn {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [extractedData, setExtractedData] = useState<ParsedReceiptData | null>(null);

  // Counts scans, so one for a removed or replaced file cannot report its result.
  const scanIdRef = useRef(0);

  const processFile = useCallback(async (file: File): Promise<ParsedReceiptData | null> => {
    const scanId = ++scanIdRef.current;
    const isCurrent = () => scanId === scanIdRef.current;

    setIsProcessing(true);
    setProgress(0);
    setOcrError(null);
    setExtractedData(null);

    try {
      const [{ extractTextFromFile }, { parseReceiptText }] = await Promise.all([
        import('@/lib/ocr/extract-receipt-text'),
        import('@/lib/ocr/parse-receipt-text'),
      ]);

      const rawText = await extractTextFromFile(file, (value) => {
        if (isCurrent()) setProgress(value);
      });
      if (!isCurrent()) return null;
      const parsed = parseReceiptText(rawText);
      setExtractedData(parsed);
      return parsed;
    } catch {
      if (isCurrent()) setOcrError('Unable to perform autofill. Please fill the form manually.');
      return null;
    } finally {
      if (isCurrent()) setIsProcessing(false);
    }
  }, []);

  const resetOcr = useCallback(() => {
    scanIdRef.current++;
    setIsProcessing(false);
    setProgress(0);
    setOcrError(null);
    setExtractedData(null);
  }, []);

  return { isProcessing, progress, ocrError, extractedData, processFile, resetOcr };
}

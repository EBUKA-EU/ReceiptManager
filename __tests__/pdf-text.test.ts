import { describe, expect, it } from 'vitest';
import { joinPdfTextItems, type PdfTextItem } from '@/lib/ocr/pdf-text';
import { parseReceiptText } from '@/lib/ocr/parse-receipt-text';

/** Text items laid out like a PDF receipt: one row per y position. */
function row(y: number, ...parts: string[]): PdfTextItem[] {
  return parts.map((str) => ({ str, transform: [1, 0, 0, 1, 0, y] }));
}

const receiptItems: PdfTextItem[] = [
  ...row(800, 'CORNER', 'BAKERY', 'LTD'),
  ...row(780, '12 High Street'),
  ...row(760, 'Date:', '03/12/2026'),
  ...row(740, 'Croissant', '3.50'),
  ...row(720, 'TOTAL', '3.50'),
];

describe('joinPdfTextItems', () => {
  it('starts a new line when the text moves down the page', () => {
    expect(joinPdfTextItems(receiptItems)).toBe(
      'CORNER BAKERY LTD\n12 High Street\nDate: 03/12/2026\nCroissant 3.50\nTOTAL 3.50'
    );
  });

  it('honours pdfjs line-end markers', () => {
    expect(
      joinPdfTextItems([{ str: 'Shop', hasEOL: true }, { str: '' }, { str: 'Total 5.00' }])
    ).toBe('Shop\nTotal 5.00');
  });

  it('lets the parser find the merchant instead of the whole receipt', () => {
    const parsed = parseReceiptText(joinPdfTextItems(receiptItems));

    expect(parsed.merchantName).toBe('CORNER BAKERY LTD');
    expect(parsed.amount).toBe('3.50');
  });
});

/** The parts of a pdfjs text item this module reads. */
export type PdfTextItem = {
  str?: string;
  /** True when pdfjs saw a line break after this item. */
  hasEOL?: boolean;
  /** Text matrix; index 5 is the item's vertical position on the page. */
  transform?: number[];
};

/** Vertical movement (in PDF units) treated as starting a new line. */
const LINE_GAP = 2;

/**
 * Joins a PDF page's text items back into lines.
 *
 * Receipt parsing works line by line (the merchant is usually the first line),
 * so items are separated by a newline when pdfjs marks a line end or the text
 * moves to a different height, and by a space otherwise. Joining everything
 * with spaces made the whole receipt one line, which ended up in the merchant
 * field.
 */
export function joinPdfTextItems(items: ReadonlyArray<PdfTextItem | object>): string {
  let text = '';
  let lastY: number | undefined;

  // Marked-content entries carry no text and fall through as empty strings.
  for (const item of items as ReadonlyArray<PdfTextItem>) {
    const str = item.str ?? '';
    const y = item.transform?.[5];

    if (text && !text.endsWith('\n')) {
      const movedLine = y !== undefined && lastY !== undefined && Math.abs(y - lastY) > LINE_GAP;
      text += movedLine ? '\n' : ' ';
    }

    text += str;
    if (item.hasEOL) text += '\n';
    if (y !== undefined) lastY = y;
  }

  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

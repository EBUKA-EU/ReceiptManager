import { describeCategoryFilter } from '@/lib/receipts/categories';

type ReceiptReportRow = {
  merchant_name: string;
  category: string | null;
  amount: number;
  currency: string;
  purchased_at: string;
};

type PreparedRow = {
  date: string;
  merchantLines: string[];
  amount: string;
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const PAGE_MARGIN = 44;
const BRAND = {
  primary: '0.18 0.69 0.38',
  primaryDark: '0.10 0.48 0.27',
  text: '0.11 0.11 0.12',
  muted: '0.44 0.47 0.50',
  border: '0.86 0.89 0.91',
  soft: '0.95 0.98 0.96',
  softAlt: '0.98 0.99 0.99',
};

function escapePdfText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString().split('T')[0];
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(amount);
}

function wrapText(text: string, maxLength: number) {
  if (text.length <= maxLength) return [text];

  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxLength) {
      current = candidate;
      continue;
    }

    if (current) lines.push(current);
    current = word;
  }

  if (current) lines.push(current);
  return lines;
}

function rect(x: number, y: number, width: number, height: number, fill: string) {
  return `${fill} rg\n${x} ${y} ${width} ${height} re f`;
}

function line(x1: number, y1: number, x2: number, y2: number, stroke: string, width = 1) {
  return `${stroke} RG\n${width} w\n${x1} ${y1} m\n${x2} ${y2} l S`;
}

function text(
  x: number,
  y: number,
  value: string,
  options?: {
    font?: 'F1' | 'F2';
    size?: number;
    color?: string;
  }
) {
  const font = options?.font ?? 'F1';
  const size = options?.size ?? 11;
  const color = options?.color ?? BRAND.text;
  return `BT\n/${font} ${size} Tf\n${color} rg\n1 0 0 1 ${x} ${y} Tm\n(${escapePdfText(value)}) Tj\nET`;
}

function prepareRows(receipts: ReceiptReportRow[]) {
  return receipts.map((receipt): PreparedRow => {
    const merchantBlock = `${receipt.merchant_name} - ${receipt.category ?? 'Uncategorized'}`;
    return {
      date: formatDate(receipt.purchased_at),
      merchantLines: wrapText(merchantBlock, 42),
      amount: formatAmount(receipt.amount, receipt.currency),
    };
  });
}

function paginateRows(rows: PreparedRow[]) {
  const firstPageRows: PreparedRow[] = [];
  const otherPages: PreparedRow[][] = [];

  let bucket = firstPageRows;
  let usedLines = 0;
  let capacity = 23;

  for (const row of rows) {
    const rowLines = Math.max(1, row.merchantLines.length) + 1;
    if (usedLines + rowLines > capacity) {
      bucket = [];
      otherPages.push(bucket);
      usedLines = 0;
      capacity = 30;
    }
    bucket.push(row);
    usedLines += rowLines;
  }

  return [firstPageRows, ...otherPages];
}

function buildSummaryLines(args: {
  startDate: string;
  endDate: string;
  receiptCount: number;
  totalsByCurrency: Map<string, number>;
}) {
  const totalLabels = Array.from(args.totalsByCurrency.entries()).map(
    ([currency, total]) => `${currency}: ${formatAmount(total, currency)}`
  );

  return [
    { label: 'Reporting window', value: `${args.startDate} to ${args.endDate}` },
    { label: 'Receipts included', value: String(args.receiptCount) },
    {
      label: 'Totals',
      value: totalLabels.length > 0 ? totalLabels.join('  |  ') : 'No receipts in selected range',
    },
  ];
}

function buildPageStream(args: {
  pageIndex: number;
  pageCount: number;
  rows: PreparedRow[];
  summaryLines: Array<{ label: string; value: string }>;
  subtitle: string;
  emptyMessage: string;
}) {
  const commands: string[] = [];
  const contentWidth = PAGE_WIDTH - PAGE_MARGIN * 2;

  commands.push(rect(0, PAGE_HEIGHT - 124, PAGE_WIDTH, 124, BRAND.primary));
  commands.push(rect(0, PAGE_HEIGHT - 134, PAGE_WIDTH, 10, BRAND.primaryDark));
  commands.push(
    text(PAGE_MARGIN, PAGE_HEIGHT - 52, 'Receipt Manager', { font: 'F2', size: 12, color: '1 1 1' })
  );
  commands.push(
    text(PAGE_MARGIN, PAGE_HEIGHT - 78, 'Receipt Expense Report', {
      font: 'F2',
      size: 24,
      color: '1 1 1',
    })
  );
  commands.push(
    text(PAGE_MARGIN, PAGE_HEIGHT - 100, args.subtitle, {
      size: 10,
      color: '0.92 0.98 0.95',
    })
  );

  let cursorY = PAGE_HEIGHT - 170;

  if (args.pageIndex === 0) {
    commands.push(rect(PAGE_MARGIN, cursorY - 82, contentWidth, 82, BRAND.soft));
    commands.push(
      line(PAGE_MARGIN, cursorY - 82, PAGE_MARGIN + contentWidth, cursorY - 82, BRAND.border)
    );

    let summaryY = cursorY - 24;
    for (const item of args.summaryLines) {
      commands.push(
        text(PAGE_MARGIN + 18, summaryY, item.label.toUpperCase(), {
          font: 'F2',
          size: 8,
          color: BRAND.muted,
        })
      );
      commands.push(
        text(PAGE_MARGIN + 140, summaryY - 1, item.value, {
          font: 'F1',
          size: 10,
          color: BRAND.text,
        })
      );
      summaryY -= 22;
    }

    cursorY -= 110;
  } else {
    commands.push(
      text(
        PAGE_MARGIN,
        cursorY - 6,
        `Continued report - Page ${args.pageIndex + 1} of ${args.pageCount}`,
        {
          font: 'F2',
          size: 10,
          color: BRAND.muted,
        }
      )
    );
    cursorY -= 26;
  }

  const tableTop = cursorY;
  commands.push(rect(PAGE_MARGIN, tableTop - 28, contentWidth, 28, BRAND.primaryDark));
  commands.push(
    text(PAGE_MARGIN + 14, tableTop - 18, 'DATE', { font: 'F2', size: 9, color: '1 1 1' })
  );
  commands.push(
    text(PAGE_MARGIN + 112, tableTop - 18, 'MERCHANT / CATEGORY', {
      font: 'F2',
      size: 9,
      color: '1 1 1',
    })
  );
  commands.push(
    text(PAGE_MARGIN + contentWidth - 90, tableTop - 18, 'AMOUNT', {
      font: 'F2',
      size: 9,
      color: '1 1 1',
    })
  );

  let rowY = tableTop - 40;
  args.rows.forEach((row, index) => {
    const rowHeight = Math.max(28, row.merchantLines.length * 14 + 10);

    if (index % 2 === 0) {
      commands.push(
        rect(PAGE_MARGIN, rowY - rowHeight + 6, contentWidth, rowHeight, BRAND.softAlt)
      );
    }

    commands.push(text(PAGE_MARGIN + 14, rowY - 8, row.date, { size: 10, color: BRAND.text }));

    let merchantY = rowY - 8;
    row.merchantLines.forEach((lineText, lineIndex) => {
      commands.push(
        text(PAGE_MARGIN + 112, merchantY, lineText, {
          font: lineIndex === 0 ? 'F2' : 'F1',
          size: 10,
          color: lineIndex === 0 ? BRAND.text : BRAND.muted,
        })
      );
      merchantY -= 14;
    });

    commands.push(
      text(PAGE_MARGIN + contentWidth - 90, rowY - 8, row.amount, {
        font: 'F2',
        size: 10,
        color: BRAND.text,
      })
    );
    commands.push(
      line(
        PAGE_MARGIN,
        rowY - rowHeight + 4,
        PAGE_MARGIN + contentWidth,
        rowY - rowHeight + 4,
        BRAND.border,
        0.6
      )
    );

    rowY -= rowHeight;
  });

  if (args.rows.length === 0) {
    commands.push(rect(PAGE_MARGIN, rowY - 42, contentWidth, 42, BRAND.softAlt));
    commands.push(
      text(PAGE_MARGIN + 16, rowY - 22, args.emptyMessage, {
        size: 11,
        color: BRAND.muted,
      })
    );
    rowY -= 52;
  }

  commands.push(
    text(
      PAGE_MARGIN,
      24,
      `Generated by Receipt Manager - Page ${args.pageIndex + 1} of ${args.pageCount}`,
      {
        size: 9,
        color: BRAND.muted,
      }
    )
  );

  return commands.join('\n');
}

/** Longest category line that fits across the page header. */
const SUBTITLE_MAX_LENGTH = 95;

export function buildReceiptReportPdf(args: {
  startDate: string;
  endDate: string;
  /** Categories the report is limited to; empty or missing means all. */
  categories?: string[];
  receipts: ReceiptReportRow[];
}) {
  const categories = args.categories ?? [];
  let subtitle = 'Tax-ready export for reimbursements, accounting, and internal review.';
  if (categories.length > 0) {
    subtitle = `Categories: ${describeCategoryFilter(categories)}`;
    if (subtitle.length > SUBTITLE_MAX_LENGTH) {
      subtitle = `${subtitle.slice(0, SUBTITLE_MAX_LENGTH - 3)}...`;
    }
  }
  const emptyMessage =
    categories.length > 0
      ? 'No receipts found in the selected dates and categories.'
      : 'No receipts found in the selected date range.';

  const totalsByCurrency = new Map<string, number>();
  args.receipts.forEach((receipt) => {
    totalsByCurrency.set(
      receipt.currency,
      (totalsByCurrency.get(receipt.currency) ?? 0) + receipt.amount
    );
  });

  const rows = prepareRows(args.receipts);
  const pages = paginateRows(rows);
  const summaryLines = buildSummaryLines({
    startDate: args.startDate,
    endDate: args.endDate,
    receiptCount: args.receipts.length,
    totalsByCurrency,
  });
  const pageStreams = pages.map((pageRows, pageIndex) =>
    buildPageStream({
      pageIndex,
      pageCount: pages.length,
      rows: pageRows,
      summaryLines,
      subtitle,
      emptyMessage,
    })
  );

  const objects: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');

  const pageObjectNumbers: number[] = [];
  const contentObjectNumbers: number[] = [];
  const pageObjectsStart = 3;

  pageStreams.forEach((_, index) => {
    pageObjectNumbers.push(pageObjectsStart + index * 2);
    contentObjectNumbers.push(pageObjectsStart + index * 2 + 1);
  });

  objects.push(
    `<< /Type /Pages /Count ${pageStreams.length} /Kids [${pageObjectNumbers
      .map((n) => `${n} 0 R`)
      .join(' ')}] >>`
  );

  const helveticaRegularObjectNumber = 3 + pageStreams.length * 2;
  const helveticaBoldObjectNumber = helveticaRegularObjectNumber + 1;

  pageStreams.forEach((stream, index) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${helveticaRegularObjectNumber} 0 R /F2 ${helveticaBoldObjectNumber} 0 R >> >> /Contents ${contentObjectNumbers[index]} 0 R >>`
    );
    objects.push(
      `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`
    );
  });

  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';

  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}

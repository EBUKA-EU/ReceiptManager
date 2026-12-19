export type CsvReceipt = {
  purchased_at: string;
  merchant_name: string;
  category: string | null;
  amount: number;
  currency: string;
  notes: string | null;
  validation_status: string;
  created_at: string;
};

const HEADERS = [
  'Purchase date',
  'Merchant',
  'Category',
  'Amount',
  'Currency',
  'Notes',
  'Validation status',
  'Added on',
];

/**
 * Formats one CSV cell. Quotes the value when it contains a comma, quote or
 * line break, and prefixes text that starts with = + - @ (or a tab/return)
 * with an apostrophe, so a spreadsheet does not run it as a formula
 * ("CSV injection") when the user opens the file.
 */
export function toCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';

  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildReceiptsCsv(receipts: CsvReceipt[]): string {
  const rows = receipts.map((receipt) =>
    [
      receipt.purchased_at.slice(0, 10),
      receipt.merchant_name,
      receipt.category,
      Number(receipt.amount).toFixed(2),
      receipt.currency,
      receipt.notes,
      receipt.validation_status,
      receipt.created_at.slice(0, 10),
    ]
      .map(toCsvCell)
      .join(',')
  );

  // A byte-order mark lets Excel open the file as UTF-8.
  return '﻿' + [HEADERS.join(','), ...rows].join('\r\n') + '\r\n';
}

/** Categories offered when creating, editing and exporting receipts. */
export const RECEIPT_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Shopping',
  'Entertainment',
  'Utilities',
  'Healthcare',
  'Travel',
  'Education',
  'Other',
];

/**
 * Reads the categories chosen for an export. An empty list means every
 * category. Returns null when any value is not a known category.
 */
export function parseCategoryFilter(values: string[]): string[] | null {
  const chosen = Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
  return chosen.every((value) => RECEIPT_CATEGORIES.includes(value)) ? chosen : null;
}

/** Short description of a category filter for report headings. */
export function describeCategoryFilter(categories: string[]): string {
  return categories.length === 0 ? 'All categories' : categories.join(', ');
}

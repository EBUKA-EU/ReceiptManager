/**
 * Helpers for building PostgREST filter strings (used by supabase-js `.or()`)
 * from user input.
 *
 * In a filter string, `,` `.` `:` `(` `)` and `"` have special meaning, so a
 * search for "Smith, John" or "(test)" would break the query or add extra
 * conditions. Wrapping the value in double quotes, with `\` and `"` escaped,
 * makes PostgREST treat it as one plain value.
 */

/** Escapes LIKE wildcards so `%`, `_` and `\` in a search match themselves. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Quotes a value for use inside a PostgREST filter string. */
export function quotePostgrestValue(value: string): string {
  return `"${value.replace(/[\\"]/g, (char) => `\\${char}`)}"`;
}

/**
 * Builds `col1.ilike."%term%",col2.ilike."%term%"` for a case-insensitive
 * "contains" search across several columns, safe for any user input.
 */
export function buildIlikeSearchFilter(columns: string[], searchTerm: string): string {
  const pattern = quotePostgrestValue(`%${escapeLikePattern(searchTerm)}%`);
  return columns.map((column) => `${column}.ilike.${pattern}`).join(',');
}

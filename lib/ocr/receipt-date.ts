// Finds the purchase date in scanned receipt text.

export type ReceiptDate = {
  /** YYYY-MM-DD, or null when no usable date was found. */
  date: string | null;
  /** True when the printed date can be read two ways, such as 05/12/2026. */
  isUncertain: boolean;
};

type Candidate = ReceiptDate & { date: string; index: number; length: number };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?![a-z])';

// 2026-12-18, 2026/12/18, 2026.12.18
const YEAR_FIRST = /\b(\d{4})([-/.])(\d{1,2})\2(\d{1,2})\b/g;
// 12/18/2026, 18-12-2026, 18.12.2026, 12/18/26. Dots need a full year, so
// "1.10.25" in a list of prices is not taken for a date.
const YEAR_LAST = /\b(\d{1,2})(?:([-/])(\d{1,2})\2(\d{4}|\d{2})|\.(\d{1,2})\.(\d{4}))\b/g;
// Dec 18, 2026 and December 18th 2026
const MONTH_FIRST = new RegExp(
  `\\b${MONTH}\\.?[\\s-]*(\\d{1,2})(?:st|nd|rd|th)?,?[\\s-]+(\\d{4})\\b`,
  'gi'
);
// 18 Dec 2026 and 18-DEC-26. The last check keeps "18 Dec 10:30" from becoming 2010.
const DAY_FIRST = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s/-]*${MONTH}\\.?,?[\\s/-]*(\\d{4}|\\d{2})\\b(?!\\s*:)`,
  'gi'
);

const PAYMENT_WORDS =
  /total|payment|paid|transaction|purchased|date\s*of\s*payment|receipt\s*date/i;

/** YYYY-MM-DD for a real calendar day, or null for ones like 30 February. */
function toDay(year: number, month: number, day: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal && fullYear >= 2000 ? date.toISOString().slice(0, 10) : null;
}

/**
 * Picks between the ways one printed date can be read, listed most likely
 * first. A purchase cannot be in the future, and is rarely over three years old.
 */
function choose(readings: (string | null)[], today: string): ReceiptDate {
  const possible = [...new Set(readings)].filter(
    (day): day is string => day !== null && day <= today
  );
  const oldest = `${Number(today.slice(0, 4)) - 3}${today.slice(4)}`;
  const recent = possible.filter((day) => day >= oldest);
  const best = recent.length > 0 ? recent : possible;
  return { date: best[0] ?? null, isUncertain: best.length > 1 };
}

function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Prefers a date near words like "total" or "paid", then the latest date. */
export function findReceiptDate(text: string, today = localToday()): ReceiptDate {
  const found: Candidate[] = [];
  const add = (match: RegExpMatchArray, readings: (string | null)[]) => {
    const { date, isUncertain } = choose(readings, today);
    if (date) found.push({ date, isUncertain, index: match.index!, length: match[0].length });
  };
  const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

  for (const match of text.matchAll(YEAR_FIRST)) {
    add(match, [toDay(Number(match[1]), Number(match[3]), Number(match[4]))]);
  }
  for (const match of text.matchAll(YEAR_LAST)) {
    const [first, second, last] = [match[1], match[3] ?? match[5], match[4] ?? match[6]].map(
      Number
    );
    const readings = [toDay(last, first, second), toDay(last, second, first)];
    // Card machines often print 26/12/18 for 18 December 2026.
    if (last < 100) readings.push(toDay(first, second, last));
    add(match, readings);
  }
  for (const match of text.matchAll(MONTH_FIRST)) {
    add(match, [toDay(Number(match[3]), monthNumber(match[1]), Number(match[2]))]);
  }
  for (const match of text.matchAll(DAY_FIRST)) {
    add(match, [toDay(Number(match[3]), monthNumber(match[2]), Number(match[1]))]);
  }

  found.sort((a, b) => a.index - b.index);
  const chosen =
    found.find(({ index, length }) =>
      PAYMENT_WORDS.test(text.slice(Math.max(0, index - 30), index + length + 30))
    ) ?? [...found].sort((a, b) => b.date.localeCompare(a.date))[0];

  return chosen
    ? { date: chosen.date, isUncertain: chosen.isUncertain }
    : { date: null, isUncertain: false };
}

export type ParsedReceiptData = {
  merchantName: string | null;
  amount: string | null;
  date: string | null;
  category: string | null;
};

// ---------------------------------------------------------------------------
// Category keyword map — maps receipt text signals to the exact category
// strings used in the form dropdown. Order matters: first match wins, so
// more-specific patterns appear before broad ones.
// ---------------------------------------------------------------------------
const CATEGORY_RULES: { pattern: RegExp; category: string }[] = [
  // Education
  {
    pattern:
      /\b(?:tuition|semester|enrollment|enrolment|student\s*fee|course\s*fee|college|university|school|academy|institute|campus|education|scholarship|registrar|admission|faculty|NSCC|lecture|diploma|degree|transcript)\b/i,
    category: 'Education',
  },
  // Healthcare
  {
    pattern:
      /\b(?:hospital|clinic|pharmacy|prescription|medical|dental|doctor|physician|patient|copay|co-pay|health\s*care|lab\s*test|diagnosis|therapy|physio|optometrist|vaccine|insurance\s*claim)\b/i,
    category: 'Healthcare',
  },
  // Travel
  {
    pattern:
      /\b(?:airline|airways|flight|boarding\s*pass|hotel|motel|resort|airbnb|booking\.com|expedia|travel|luggage|baggage|taxi\s*(?:to|from)\s*airport|car\s*rental|rental\s*car|amtrak|greyhound|cruise|hostel|check-in|check-out)\b/i,
    category: 'Travel',
  },
  // Transport (local commute, not travel)
  {
    pattern:
      /\b(?:uber|lyft|taxi|cab|transit|subway|metro|bus\s*(?:pass|ticket|fare)|parking|fuel|gasoline|petrol|diesel|gas\s*station|toll|e-?z?\s*pass|charging\s*station)\b/i,
    category: 'Transport',
  },
  // Utilities
  {
    pattern:
      /\b(?:electric(?:ity)?|hydro|water\s*bill|internet|broadband|cable|phone\s*bill|telecom|mobile\s*plan|cell\s*plan|gas\s*bill|heating|sewer|waste|garbage|recycling|utility|utilities)\b/i,
    category: 'Utilities',
  },
  // Entertainment
  {
    pattern:
      /\b(?:cinema|movie|theatre|theater|concert|ticket(?:master)?|netflix|spotify|disney|hulu|streaming|game|gaming|playstation|xbox|nintendo|steam|subscription|museum|amusement|arcade|bowling|karaoke)\b/i,
    category: 'Entertainment',
  },
  // Groceries
  {
    pattern:
      /\b(?:grocery|groceries|supermarket|walmart|costco|loblaws|sobeys|aldi|lidl|kroger|safeway|whole\s*foods|trader\s*joe|no\s*frills|freshco|metro\s*(?:grocery|market)|produce|dairy|bakery|deli|frozen\s*foods)\b/i,
    category: 'Groceries',
  },
  // Food & Dining
  {
    pattern:
      /\b(?:restaurant|cafe|coffee|starbucks|tim\s*hortons|mcdonald|burger|pizza|sub(?:way)?|dine-?in|take-?out|delivery|doordash|skip\s*the\s*dishes|uber\s*eats|grubhub|tip|gratuity|waiter|server|table\s*#|food\s*court|bar\s*&?\s*grill|bistro|pub|tavern|brunch|appetizer|entree|dessert)\b/i,
    category: 'Food & Dining',
  },
  // Shopping (general retail — kept last among specifics so the above win)
  {
    pattern:
      /\b(?:amazon|ebay|shop|store|retail|clothing|apparel|fashion|electronics|best\s*buy|target|ikea|home\s*depot|canadian\s*tire|staples|office\s*depot|merchandise|item\s*#|sku|qty|quantity)\b/i,
    category: 'Shopping',
  },
];

/**
 * Parses raw OCR / PDF-extracted text from a receipt and extracts key fields
 * heuristically. Results should always be reviewed by the user.
 */
export function parseReceiptText(text: string): ParsedReceiptData {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Also work with the full text as a single block for regex scanning.
  const block = text.replace(/\n/g, ' ');

  // ---------------------------------------------------------------------------
  // Merchant name — multi-strategy with priority ordering.
  // ---------------------------------------------------------------------------

  const looksLikeAddress = (l: string) =>
    /^\d+\s+\w/.test(l) ||
    /\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b/i.test(l) ||
    /\b\d{5}(-\d{4})?\b/.test(l) ||
    /^[\d\s().+\-]{7,}$/.test(l) ||
    /^\d[\d\s\/\-.,:]*$/.test(l);

  const looksLikePersonName = (l: string) => {
    const words = l.split(/\s+/);
    return (
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => /^[A-Z][a-z]+$/.test(w)) &&
      !/\d/.test(l)
    );
  };

  const isUsableLine = (l: string) =>
    l.length > 2 && !looksLikeAddress(l) && !looksLikePersonName(l);

  let merchantName: string | null = null;

  // Strategy 1 — explicit issuer label
  const issuerLabelPattern =
    /^(?:from|vendor|merchant|sold\s*by|issued\s*by|billed\s*by|payee|paid\s*to)[:\s]+(.+)$/i;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(issuerLabelPattern);
    if (match) {
      const candidate = match[1].trim();
      if (candidate.length > 2) {
        merchantName = candidate;
        break;
      }
      if (i + 1 < lines.length && isUsableLine(lines[i + 1])) {
        merchantName = lines[i + 1];
        break;
      }
    }
  }

  // Strategy 2 — line after a receipt-title anchor
  if (!merchantName) {
    const anchorPattern =
      /payment\s*receipt|receipt\s*from|tax\s*invoice|official\s*receipt|invoice\s*from|receipt\s*#|payment\s*confirmation/i;
    for (let i = 0; i < lines.length - 1; i++) {
      if (anchorPattern.test(lines[i])) {
        for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
          if (isUsableLine(lines[j]) && !/^receipt/i.test(lines[j])) {
            merchantName = lines[j];
            break;
          }
        }
        if (merchantName) break;
      }
    }
  }

  // Strategy 3 — business-name keyword scoring
  if (!merchantName) {
    const bizKeywords =
      /\b(?:inc|ltd|llc|corp|co|college|university|school|institute|academy|hospital|clinic|bank|credit\s*union|authority|services|solutions|group|associates|foundation|ministry|department|government|store|shop|restaurant|cafe|hotel|airline|airways)\b/i;
    const allCapsWords = (l: string) => {
      const words = l.split(/\s+/).filter((w) => w.length > 1);
      return words.length >= 2 && words.every((w) => w === w.toUpperCase() && /[A-Z]/.test(w));
    };
    let bestScore = -1;
    for (const line of lines) {
      if (!isUsableLine(line)) continue;
      let score = 0;
      if (bizKeywords.test(line)) score += 3;
      if (allCapsWords(line)) score += 2;
      if (line.length >= 5 && line.length <= 60) score += 1;
      if (score > bestScore) {
        bestScore = score;
        merchantName = line;
      }
    }
    if (bestScore < 1) merchantName = null;
  }

  // Strategy 4 — last usable line
  if (!merchantName) {
    for (let i = lines.length - 1; i >= 0; i--) {
      if (isUsableLine(lines[i])) {
        merchantName = lines[i];
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Amount — supports thousands separators, trailing currency symbols, and
  // various total-label formats.
  //
  // Handles all of:
  //   Total $12.99  |  Total: 12.99  |  10,099.50 $  |  $1,234.56
  //   Total (CAD) 10,099.50 $  |  AMOUNT PAID: $5.00
  // ---------------------------------------------------------------------------

  // Normalise an extracted numeric string: strip thousand separators & currency symbols
  const normaliseAmount = (raw: string): string => {
    const cleaned = raw.replace(/[$€£¥\s]/g, '').replace(/,(\d{3})/g, '$1');
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num.toFixed(2) : cleaned;
  };

  // Pattern 1 — labelled total: "Total", "Amount Due", "Grand Total", etc.
  const totalLabelPattern =
    /(?:total|amount\s*due|amount\s*paid|grand\s*total|balance\s*due|total\s*\([^)]*\))\s*[:\s]*[$€£¥]?\s*([\d,]+\.\d{2})\s*[$€£¥]?/gi;

  // Pattern 2 — dollar/currency-sign amounts: $1,234.56 or 1,234.56 $
  const currencyAmountPattern = /[$€£¥]\s*([\d,]+\.\d{2})|([\d,]+\.\d{2})\s*[$€£¥]/g;

  // Pattern 3 — bare decimal amounts as a final fallback
  const bareDecimalPattern = /\b([\d,]+\.\d{2})\b/g;

  let amount: string | null = null;

  // Try labelled totals first (highest confidence)
  const totalMatches = [...block.matchAll(totalLabelPattern)].map((m) =>
    parseFloat(normaliseAmount(m[1]))
  );
  if (totalMatches.length > 0) {
    // Pick the last "total" — documents often list subtotal then grand total
    amount = totalMatches[totalMatches.length - 1].toFixed(2);
  }

  // Fall back to largest currency-sign amount
  if (!amount) {
    const currencyMatches = [...block.matchAll(currencyAmountPattern)].map((m) =>
      parseFloat(normaliseAmount(m[1] ?? m[2]))
    );
    if (currencyMatches.length > 0) {
      amount = Math.max(...currencyMatches).toFixed(2);
    }
  }

  // Fall back to largest bare decimal
  if (!amount) {
    const bareMatches = [...block.matchAll(bareDecimalPattern)].map((m) =>
      parseFloat(normaliseAmount(m[1]))
    );
    if (bareMatches.length > 0) {
      amount = Math.max(...bareMatches).toFixed(2);
    }
  }

  // ---------------------------------------------------------------------------
  // Date — multi-format extraction, preferring dates on or near a "total" /
  // "payment" / "date of payment" line, then falling back to the latest date.
  // ---------------------------------------------------------------------------

  const parseDateString = (raw: string): Date | null => {
    // JavaScript reads "2026-03-05" as midnight UTC, which is still 4 March in
    // Canada. Build the date from its parts so it stays the day on the receipt.
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
    if (iso) {
      const [year, month, day] = iso.slice(1).map(Number);
      const local = new Date(year, month - 1, day);
      // Impossible dates such as 2026-02-30 roll over to another day; skip them.
      return local.getMonth() === month - 1 && local.getDate() === day ? local : null;
    }

    const d = new Date(raw);
    return !isNaN(d.getTime()) ? d : null;
  };

  const formatDate = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Collect ALL date candidates from the text
  const dateRegexes: RegExp[] = [
    /\b(\d{4}-\d{1,2}-\d{1,2})\b/g,
    /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/g,
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})\b/gi,
  ];

  const allDates: { value: Date; context: string }[] = [];
  for (const rx of dateRegexes) {
    for (const m of block.matchAll(rx)) {
      const d = parseDateString(m[1]);
      const start = Math.max(0, m.index! - 30);
      const end = Math.min(block.length, m.index! + m[0].length + 30);
      if (d) allDates.push({ value: d, context: block.slice(start, end) });
    }
  }

  let date: string | null = null;
  if (allDates.length > 0) {
    // Prefer a date near payment/total keywords
    const paymentKeyword =
      /total|payment|paid|transaction|purchased|date\s*of\s*payment|receipt\s*date/i;
    const preferred = allDates.find((d) => paymentKeyword.test(d.context));
    const chosen = preferred ?? allDates[allDates.length - 1];
    date = formatDate(chosen.value);
  }

  // ---------------------------------------------------------------------------
  // Category — scan the full text against keyword rules.
  // ---------------------------------------------------------------------------
  let category: string | null = null;
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(block)) {
      category = rule.category;
      break;
    }
  }

  return { merchantName, amount, date, category };
}

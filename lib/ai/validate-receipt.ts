import { generateObject } from 'ai';
import { z } from 'zod';
import { createOpenRouterClient } from '@/lib/ai/openrouter';
import type { ReceiptAiExtractedData, ReceiptValidationStatus } from '@/lib/supabase/types';

// ---------------------------------------------------------------------------
// Extract plain text from a PDF buffer using pdf-parse (Node-native, no worker).
// ---------------------------------------------------------------------------
async function extractPdfText(buffer: Buffer): Promise<string> {
  // Import the internal lib directly to skip pdf-parse's self-test (which reads
  // test/data/05-versions-space.pdf and throws ENOENT in CI / Next.js).

  const pdfParse = require('pdf-parse/lib/pdf-parse') as (
    buffer: Buffer
  ) => Promise<{ text: string }>;
  const result = await pdfParse(buffer);
  return result.text ?? '';
}

// ---------------------------------------------------------------------------
// Schema for the structured response we expect from the AI model.
// ---------------------------------------------------------------------------
const ReceiptValidationSchema = z.object({
  is_valid_receipt: z
    .boolean()
    .describe(
      'True if the document is a proof of payment or financial transaction, false otherwise.'
    ),
  reason: z
    .string()
    .describe(
      'A brief explanation. If invalid, describe why (e.g. "This appears to be a personal photo, not a receipt"). If valid, confirm what indicators were found.'
    ),
  merchant_name: z
    .string()
    .optional()
    .describe('The merchant, vendor, institution, or payee name, if present.'),
  amount: z
    .number()
    .optional()
    .describe('The total amount paid, as a number (e.g. 12.99), if present.'),
  currency: z
    .string()
    .optional()
    .describe('Three-letter currency code (e.g. USD, CAD, NGN), if identifiable.'),
  date: z
    .string()
    .optional()
    .describe('The payment or purchase date in ISO 8601 format (YYYY-MM-DD), if present.'),
});

// ---------------------------------------------------------------------------
// Public result type returned to the API route.
// ---------------------------------------------------------------------------
export interface ReceiptValidationResult {
  isValid: boolean;
  status: ReceiptValidationStatus;
  reason: string;
  extractedData: ReceiptAiExtractedData;
}

// ---------------------------------------------------------------------------
// Shared system prompt used for both image and text-based validation.
// ---------------------------------------------------------------------------
const VALIDATION_SYSTEM_PROMPT = `You are a strict receipt validation assistant for a receipt management application.

Your task is to decide whether an uploaded file is a genuine, completed proof of payment or financial transaction.

---

STEP 1 — READ THE DOCUMENT CAREFULLY
Look for the following indicators that are typically present on real receipts and payment proofs:

Physical / printed receipts:
- Store name, business name, or logo
- Line items with prices, subtotal, tax, and total
- Words like "TOTAL", "PAID", "CHANGE DUE", "THANK YOU", "AMOUNT PAID"
- Receipt or invoice number
- Cashier name, terminal ID, or POS reference
- Date and time of transaction

Bank / transfer receipts:
- Sender and recipient name or account number
- Reference or transaction ID
- Words like "TRANSFER SUCCESSFUL", "DEBIT", "CREDIT", "TRANSACTION COMPLETE"
- Bank name or logo
- Amount debited/credited with currency

Online order confirmations:
- Order number or booking reference
- Words like "ORDER CONFIRMED", "PAYMENT SUCCESSFUL", "THANK YOU FOR YOUR PURCHASE"
- Itemised list with a charged total
- Merchant/seller name and customer name or email

Bills showing payment made:
- "PAYMENT RECEIVED", "AMOUNT DUE: 0.00", "PAID IN FULL", "RECEIPT NO."
- Utility provider, school name, hospital name, government agency
- Account number, bill period, and paid amount

---

STEP 2 — DRAW A CONCLUSION
Based on the evidence found in STEP 1, ask yourself:
1. Does this document confirm that a payment has actually been made (not just listed as due)?
2. Is there an identifiable payee or merchant and a specific monetary amount?
3. Is there a transaction reference, date, or confirmation number?

If at least 2 of the 3 above are clearly present → mark as VALID.
If the evidence is ambiguous but the document is clearly financial in nature → mark as VALID.
If the document merely contains numbers or prices without proof of completed payment → mark as INVALID.

---

INVALID documents (always reject):
- Personal photos, selfies, screenshots of apps/websites, social media posts
- Government-issued ID cards, passports, or driver's licences
- Blank or near-blank pages
- Contracts, agreements, or quotes with no payment confirmation
- Invoices or bills where payment has NOT been made (amount still outstanding)
- Documents with financial numbers but no completed transaction evidence

---

STEP 3 — EXTRACT DATA
If valid, extract: merchant/payee name, total amount paid (as a number), currency code, and transaction date (YYYY-MM-DD).

Be strict. When genuinely unsure, prefer INVALID over VALID.`;

// ---------------------------------------------------------------------------
// Core validation function.
// - PDFs: text is first extracted (via extractPdfText / pdf-parse), then sent
//   as a text prompt. This is necessary because vision models cannot parse
//   raw PDF binary data.
// - Images (JPEG/PNG): sent directly as base64 to a vision-capable model.
// ---------------------------------------------------------------------------
// export async function validateReceiptFile(
//   fileBuffer: Buffer,
//   mimeType: string
// ): Promise<ReceiptValidationResult> {
//   const openrouter = createOpenRouterClient();

//   let object: z.infer<typeof ReceiptValidationSchema>;

//   if (mimeType === 'application/pdf') {
//     // Extract text from the PDF so the model can read the actual content.
//     const pdfText = await extractPdfText(fileBuffer);

//     if (!pdfText.trim()) {
//       // PDF has no extractable text (e.g. scanned image-only PDF).
//       // Fall back to marking as pending rather than falsely rejecting.
//       return {
//         isValid: true,
//         status: 'pending',
//         reason:
//           'PDF contains no extractable text (possibly a scanned document). Upload accepted, but receipt validation is pending.',
//         extractedData: {},
//       };
//     }

//     const result = await generateObject({
//       model: openrouter('google/gemini-2.0-flash-001'),
//       schema: ReceiptValidationSchema,
//       messages: [
//         {
//           role: 'system',
//           content: VALIDATION_SYSTEM_PROMPT,
//         },
//         {
//           role: 'user',
//           content: `Follow the 3-step process in your instructions. Here is the full text extracted from the uploaded PDF. Carefully read it, identify payment indicators, draw a conclusion, then return your structured response:\n\n${pdfText}`,
//         },
//       ],
//     });

//     object = result.object;
//   } else {
//     // Pass the Buffer directly — the SDK converts it to base64 internally.
//     // Using a data: URL wrapped in new URL() fails at the OpenRouter provider
//     // level since it expects an https:// URL object, not a data: scheme.
//     const result = await generateObject({
//       model: openrouter('google/gemini-3.7-flash'),
//       schema: ReceiptValidationSchema,
//       messages: [
//         {
//           role: 'system',
//           content: VALIDATION_SYSTEM_PROMPT,
//         },
//         {
//           role: 'user',
//           content: [
//             { type: 'image', image: fileBuffer },
//             {
//               type: 'text',
//               text: 'Follow the 3-step process in your instructions. Carefully read all text visible in this image, identify payment indicators, draw a conclusion, then return your structured response.',
//             },
//           ],
//         },
//       ],
//     });

//     object = result.object;
//   }

//   const extractedData: ReceiptAiExtractedData = {};
//   if (object.merchant_name) extractedData.merchant_name = object.merchant_name;
//   if (object.amount !== undefined) extractedData.amount = object.amount;
//   if (object.currency) extractedData.currency = object.currency;
//   if (object.date) extractedData.date = object.date;

//   return {
//     isValid: object.is_valid_receipt,
//     status: object.is_valid_receipt ? 'valid' : 'invalid',
//     reason: object.reason,
//     extractedData,
//   };
// }

export async function validateReceiptFile(
  fileBuffer: Buffer,
  mimeType: string
): Promise<ReceiptValidationResult> {
  const openrouter = createOpenRouterClient();

  let object: z.infer<typeof ReceiptValidationSchema>;

  if (mimeType === 'application/pdf') {
    const pdfText = await extractPdfText(fileBuffer);

    if (!pdfText.trim()) {
      return {
        isValid: true,
        status: 'pending',
        reason:
          'PDF contains no extractable text (possibly a scanned document). Upload accepted, but receipt validation is pending.',
        extractedData: {},
      };
    }

    const result = await generateObject({
      model: openrouter('openrouter/free'),
      schema: ReceiptValidationSchema,
      maxOutputTokens: 500,
      messages: [
        {
          role: 'system',
          content: VALIDATION_SYSTEM_PROMPT,
        },
        {
          role: 'user',
          content: `Follow the 3-step process in your instructions. Here is the full text extracted from the uploaded PDF. Carefully read it, identify payment indicators, draw a conclusion, then return your structured response:\n\n${pdfText}`,
        },
      ],
    });

    object = result.object;
  } else {
    const result = await generateObject({
      model: openrouter('openrouter/free'),
      schema: ReceiptValidationSchema,
      maxOutputTokens: 500,
      messages: [
        {
          role: 'system',
          content: VALIDATION_SYSTEM_PROMPT,
        },
        {
          role: 'user',
          content: [
            {
              type: 'image',
              image: fileBuffer,
            },
            {
              type: 'text',
              text: 'Follow the 3-step process in your instructions. Carefully read all text visible in this image, identify payment indicators, draw a conclusion, then return your structured response.',
            },
          ],
        },
      ],
    });

    object = result.object;
  }

  const extractedData: ReceiptAiExtractedData = {};

  if (object.merchant_name) {
    extractedData.merchant_name = object.merchant_name;
  }

  if (object.amount !== undefined) {
    extractedData.amount = object.amount;
  }

  if (object.currency) {
    extractedData.currency = object.currency;
  }

  if (object.date) {
    extractedData.date = object.date;
  }

  return {
    isValid: object.is_valid_receipt,
    status: object.is_valid_receipt ? 'valid' : 'invalid',
    reason: object.reason,
    extractedData,
  };
}

// AI feature switches.
//
// Receipt checks run on Amazon Bedrock. Test changes to them with
// scripts/check-receipts.mjs. The chatbots are off until they move to Bedrock.

/** Visitor chatbot (marketing pages) and dashboard assistant chatbot. */
export const AI_CHATBOTS_ENABLED = false;

/**
 * AI check that an uploaded file is a genuine receipt. While off, or when AWS
 * is unavailable, uploads are accepted and saved with validation_status 'pending'.
 */
export const AI_RECEIPT_VALIDATION_ENABLED = true;

/** AWS region the app calls. The "us." model prefix keeps processing in US regions. */
export const BEDROCK_REGION = 'us-east-2';

/** Bedrock model that checks receipts. It must be able to read images and PDFs. */
export const RECEIPT_CHECK_MODEL = 'us.amazon.nova-2-lite-v1:0';

export const AI_CHATBOT_DISABLED_MESSAGE = 'The assistant is temporarily unavailable.';

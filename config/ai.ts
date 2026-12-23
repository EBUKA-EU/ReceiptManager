// AI feature switches.
//
// Receipt checks and both chatbots run on Amazon Bedrock. Test changes to the
// receipt check with scripts/check-receipts.mjs.

/** Visitor chatbot (marketing pages) and dashboard assistant chatbot. */
export const AI_CHATBOTS_ENABLED = true;

/**
 * AI check that an uploaded file is a genuine receipt. While off, or when AWS
 * is unavailable, uploads are accepted and saved with validation_status 'pending'.
 */
export const AI_RECEIPT_VALIDATION_ENABLED = true;

/** AWS region the app calls. The "us." model prefix keeps processing in US regions. */
export const BEDROCK_REGION = 'us-east-2';

/** Bedrock model that checks receipts. It must be able to read images and PDFs. */
export const RECEIPT_CHECK_MODEL = 'us.amazon.nova-2-lite-v1:0';

/**
 * Bedrock model for both chatbots. The AWS key may only call the models its
 * IAM policy lists, so update the policy before choosing a different one.
 */
export const CHAT_MODEL = 'us.amazon.nova-2-lite-v1:0';

/** Longest chatbot answer, in tokens. Keeps each question cheap. */
export const CHAT_MAX_OUTPUT_TOKENS = 600;

/** Give up on a slow chatbot answer. */
export const CHAT_TIMEOUT_MS = 30_000;

export const AI_CHATBOT_DISABLED_MESSAGE = 'The assistant is temporarily unavailable.';

// AI feature switches.
//
// Both are temporarily OFF while the AI provider moves from OpenRouter/Gemini
// to Amazon Bedrock. Set a switch back to `true` to re-enable that feature.

/** Visitor chatbot (marketing pages) and dashboard assistant chatbot. */
export const AI_CHATBOTS_ENABLED = false;

/**
 * AI check that an uploaded file is a genuine receipt. While off, uploads are
 * accepted and saved with validation_status 'pending'.
 */
export const AI_RECEIPT_VALIDATION_ENABLED = false;

export const AI_CHATBOT_DISABLED_MESSAGE = 'The assistant is temporarily unavailable.';

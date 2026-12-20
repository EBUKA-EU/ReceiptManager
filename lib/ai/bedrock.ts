// Server-only: Amazon Bedrock client for the AI features.

import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { BEDROCK_REGION } from '@/config/ai';

/** Thrown when the AWS keys are missing, before any request is made. */
export class BedrockNotConfiguredError extends Error {
  constructor() {
    super('BEDROCK_ACCESS_KEY_ID and BEDROCK_SECRET_ACCESS_KEY must be set.');
    this.name = 'BedrockNotConfiguredError';
  }
}

export function createBedrockClient() {
  // Own names rather than AWS_*, which the hosting platform may also set for
  // its own use.
  const accessKeyId = process.env.BEDROCK_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.BEDROCK_SECRET_ACCESS_KEY?.trim();

  if (!accessKeyId || !secretAccessKey) {
    throw new BedrockNotConfiguredError();
  }

  return createAmazonBedrock({ region: BEDROCK_REGION, accessKeyId, secretAccessKey });
}

// Server-only: Amazon Bedrock client for the AI features.

import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { APICallError, wrapLanguageModel } from 'ai';
import { BEDROCK_REGION } from '@/config/ai';

/** Thrown when the AWS keys are missing, before any request is made. */
export class BedrockNotConfiguredError extends Error {
  constructor() {
    super('BEDROCK_ACCESS_KEY_ID and BEDROCK_SECRET_ACCESS_KEY must be set.');
    this.name = 'BedrockNotConfiguredError';
  }
}

/**
 * Thrown when the AWS account has used up its daily allowance, or has none.
 * Says nothing about the file being checked.
 */
export class BedrockDailyQuotaError extends Error {
  constructor(cause: unknown) {
    super('The AWS account has reached its daily Bedrock token limit.', { cause });
    this.name = 'BedrockDailyQuotaError';
  }
}

function isDailyQuotaError(error: unknown) {
  return (
    APICallError.isInstance(error) && error.statusCode === 429 && /per day/i.test(error.message)
  );
}

export function createBedrockModel(modelId: string) {
  // Own names rather than AWS_*, which the hosting platform may also set for
  // its own use.
  const accessKeyId = process.env.BEDROCK_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.BEDROCK_SECRET_ACCESS_KEY?.trim();

  if (!accessKeyId || !secretAccessKey) {
    throw new BedrockNotConfiguredError();
  }

  const bedrock = createAmazonBedrock({ region: BEDROCK_REGION, accessKeyId, secretAccessKey });

  return wrapLanguageModel({
    model: bedrock(modelId),
    middleware: {
      specificationVersion: 'v3',
      // The AI SDK retries every 429. Waiting a few seconds cannot help with a
      // daily limit, so replace that error with one the SDK does not retry.
      wrapGenerate: async ({ doGenerate }) => {
        try {
          return await doGenerate();
        } catch (error) {
          throw isDailyQuotaError(error) ? new BedrockDailyQuotaError(error) : error;
        }
      },
    },
  });
}

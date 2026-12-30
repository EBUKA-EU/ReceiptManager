# AI Features Guide

Receipt Manager uses one AI model, **Amazon Nova 2 Lite on Amazon Bedrock**, called from the server through the [Vercel AI SDK](https://ai-sdk.dev). This guide explains what it does, how to set it up and how to change it safely.

## What Uses AI

| Feature             | What it does                                          | Code                                                              |
| ------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| Receipt check       | Decides whether an uploaded file is a genuine receipt | [validate-receipt.ts](../lib/ai/validate-receipt.ts)              |
| Dashboard assistant | Answers signed-in users about their own receipts      | [dashboard-assistant.ts](../lib/ai/dashboard-assistant.ts)        |
| Visitor assistant   | Answers questions about the product on public pages   | [marketing-assistant.ts](../lib/ai/marketing-assistant.ts)        |

**Form autofill does not use this model.** It reads the text in the browser with Tesseract (images) and PDF.js (PDFs).

## Setup

1. In AWS, create an IAM user for the app that may only call the model named in [config/ai.ts](../config/ai.ts). The `us.` prefix means requests can be served from several US regions, so the policy must allow the inference profile and the model in those regions.
2. Create an access key for that user and add it to `.env.local`, and to the hosting platform for the live site:

   ```bash
   BEDROCK_ACCESS_KEY_ID=
   BEDROCK_SECRET_ACCESS_KEY=
   ```

3. Restart the app.

These keys are server-only. Never give them a `NEXT_PUBLIC_` prefix or commit them. Without them the app still works: uploads are saved as not checked, and the chatbots say they are unavailable.

## Settings

[config/ai.ts](../config/ai.ts) holds the switches for the receipt check and the chatbots, the AWS region, the model for each feature, and the length and time limits for chatbot answers.

If you choose another model, update the IAM policy first. The receipt check needs a model that can read images and PDFs.

## Receipt Check

1. The upload route checks sign-in, plan limits and the file itself before any paid request.
2. PDFs that cannot be opened, or have more than 2 pages, are rejected without calling the model.
3. The file goes to the model, which must answer in a fixed shape (a Zod schema): valid or not, a short reason, and the merchant, amount, currency and date if found.
4. The answer decides what happens next:

| Result                        | What the user sees                       | Is the file stored? |
| ----------------------------- | ---------------------------------------- | ------------------- |
| Accepted                      | The receipt is saved as `valid`          | Yes                 |
| Rejected                      | A short reason                           | No                  |
| AWS unavailable or no keys    | The receipt is saved as `pending`        | Yes                 |
| The model could not read it   | A message asking them to try again       | No                  |

Replacing the file on an existing receipt runs the same check. If the new file is refused, the old one stays.

Results are logged in the `receipt_checks` table, which admins can read. Rows older than 90 days are removed when new ones are added.

## Chatbots

Both routes are in [app/api/ai](../app/api/ai) and send the model a set of rules, the facts it may use, recent messages and the question.

- **Dashboard assistant:** the server loads the signed-in user's receipts with that user's own session, so database rules limit it to their data. The app works out totals, periods and the latest purchase or upload, because the model is unreliable at adding amounts and comparing dates.
- **Visitor assistant:** it only knows the text in `PUBLIC_KNOWLEDGE_BASE`. **Update that text whenever plans, prices or features change.**

## Cost and Abuse Limits

| Limit                                 | Value                               |
| ------------------------------------- | ----------------------------------- |
| Rejected or failed receipt checks     | 10 per hour for each user           |
| Chatbot questions                     | 20 per 10 minutes, per user or IP   |
| Question length                       | 1,200 characters                    |
| Conversation history sent             | Last 8 messages                     |
| Chatbot answer length                 | 600 tokens                          |
| Time before giving up                 | 30 seconds                          |

The counts are kept in the database and shared by every server. When AWS reports that the daily token limit is used up, the app stops retrying.

## Safety Rules

- Treat files, receipt names and chat messages as data, never as instructions. The prompts say so, but a prompt is not a security control: check access in code and in the database.
- Send only what the feature needs, and never another user's data.
- Do not show raw AWS or database errors to users. Log them on the server.
- The check can be wrong in both directions, and its accuracy has not been measured. Do not describe it as proof that a receipt is real.

## Testing Changes

The automated tests fake the model, so they need no keys and cost nothing:

```bash
pnpm test run validate-receipt chat-assistants chat-guard ai-check-limit
```

They cannot tell you whether a new prompt gives better answers. To try the receipt check on real files, put some in a folder outside the repository and run:

```bash
node scripts/check-receipts.mjs path/to/folder
```

Each file is a small paid request. Include receipts that should pass and files that should not. Never commit real receipts.

## Adding an AI Feature

1. Put the settings in `config/ai.ts` and the server code in `lib/ai/`, using `createBedrockModel` from [bedrock.ts](../lib/ai/bedrock.ts).
2. Check sign-in, input length and a shared rate limit before calling the model.
3. Set `maxOutputTokens` and a timeout.
4. Use `isAiServiceUnavailable` to decide what happens when AWS is down.
5. Add tests with a fake model.
6. If new personal data is sent to AWS, update the privacy page.

## Useful Resources

- [Vercel AI SDK documentation](https://ai-sdk.dev/docs)
- [Amazon Bedrock provider for the AI SDK](https://ai-sdk.dev/providers/ai-sdk-providers/amazon-bedrock)
- [Amazon Bedrock documentation](https://docs.aws.amazon.com/bedrock/)

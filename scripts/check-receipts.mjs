// Runs the AI receipt check on your own files, without touching the app, the
// database or the switch in config/ai.ts. Each file is a small paid request.
//
//   node scripts/check-receipts.mjs path/to/folder
//
// Reads BEDROCK_ACCESS_KEY_ID and BEDROCK_SECRET_ACCESS_KEY from .env.local.

import fs from 'node:fs';
import path from 'node:path';
import { createViteServer } from 'vitest/node';

const TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
};

const folder = process.argv[2];
if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error('Usage: node scripts/check-receipts.mjs path/to/folder');
  process.exit(1);
}

if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');

const files = fs.readdirSync(folder).filter((name) => TYPES[path.extname(name).toLowerCase()]);
if (files.length === 0) {
  console.error('No JPG, PNG or PDF files found in that folder.');
  process.exit(1);
}

// Loads the app's TypeScript exactly as the tests do.
const vite = await createViteServer({
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': process.cwd() } },
  server: { middlewareMode: true, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});

// Errors are counted apart from rejections: those files were never judged.
const totals = { accepted: 0, rejected: 0, errors: 0 };

try {
  const { validateReceiptFile } = await vite.ssrLoadModule('/lib/ai/validate-receipt.ts');

  for (const name of files) {
    const started = Date.now();
    try {
      const result = await validateReceiptFile(
        fs.readFileSync(path.join(folder, name)),
        TYPES[path.extname(name).toLowerCase()]
      );
      console.log(
        `\n${result.isValid ? 'ACCEPTED' : 'REJECTED'}  ${name}  (${Date.now() - started} ms)`
      );
      totals[result.isValid ? 'accepted' : 'rejected'] += 1;
      console.log(`  Reason: ${result.reason}`);
      if (result.isValid) console.log(`  Found:  ${JSON.stringify(result.extractedData)}`);
    } catch (error) {
      totals.errors += 1;
      console.log(`\nERROR     ${name}  (not checked)\n  ${error.message}`);
      if (error.name === 'BedrockNotConfiguredError') break;
      if (error.name === 'BedrockDailyQuotaError') {
        console.log('\nStopped: every other file would fail the same way.');
        console.log('Check Service Quotas > Amazon Bedrock > "tokens per day" in the AWS console.');
        break;
      }
    }
  }
} finally {
  await vite.close();
}

const skipped = files.length - totals.accepted - totals.rejected - totals.errors;
console.log(
  `\n${totals.accepted} accepted, ${totals.rejected} rejected, ${totals.errors} errors, ${skipped} skipped`
);
if (totals.errors > 0) process.exitCode = 1;

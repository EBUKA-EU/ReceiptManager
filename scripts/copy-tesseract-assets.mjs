/**
 * Copies Tesseract.js worker and core WASM files into public/ so they are
 * served from the same origin and satisfy the CSP worker-src 'self' directive.
 * Run automatically via the "postinstall" npm script.
 */
import { copyFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '..', '..');

function copy(src, dest) {
  try {
    copyFileSync(src, dest);
  } catch (err) {
    // If the source doesn't exist (e.g. CI installs with --no-optional), skip silently.
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

// Worker
const workerSrc = join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js');
const workerDest = join(root, 'public', 'tesseract-worker.min.js');
copy(workerSrc, workerDest);

// Core — resolve from the hoisted tesseract.js-core package (pnpm flat or nested)
const coreDir = join(root, 'public', 'tesseract-core');
if (!existsSync(coreDir)) mkdirSync(coreDir, { recursive: true });

// Find the core package regardless of exact version
const pnpmDir = join(root, 'node_modules', '.pnpm');
let coreSrc = join(root, 'node_modules', 'tesseract.js-core'); // fallback

if (existsSync(pnpmDir)) {
  const match = readdirSync(pnpmDir).find((d) => d.startsWith('tesseract.js-core@'));
  if (match) {
    const candidate = join(pnpmDir, match, 'node_modules', 'tesseract.js-core');
    if (existsSync(candidate)) coreSrc = candidate;
  }
}

if (existsSync(coreSrc)) {
  for (const file of readdirSync(coreSrc)) {
    copy(join(coreSrc, file), join(coreDir, file));
  }
}

console.log('✔  Tesseract assets copied to public/');

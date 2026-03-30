// Allows `import('pdfjs-dist/build/pdf.worker.min.mjs')` without a type error.
// The module exposes its worker URL; we access it via `(module as any).default`.
declare module 'pdfjs-dist/build/pdf.worker.min.mjs';

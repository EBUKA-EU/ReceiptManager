// Types for the one pdf-parse file we import directly (see countPdfPages in
// lib/ai/validate-receipt.ts). The package ships none for it.
declare module 'pdf-parse/lib/pdf-parse.js' {
  export default function pdfParse(
    data: Uint8Array,
    options?: { max?: number }
  ): Promise<{ numpages: number }>;
}

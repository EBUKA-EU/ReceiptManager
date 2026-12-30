import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ParsedReceiptData } from '@/lib/ocr/parse-receipt-text';

let extractedData: ParsedReceiptData | null = null;

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/hooks/use-receipt-ocr', () => ({
  useReceiptOcr: () => ({
    isProcessing: false,
    progress: 0,
    ocrError: null,
    extractedData,
    processFile: vi.fn(),
    resetOcr: vi.fn(),
  }),
}));

import ReceiptCreateForm from '@/components/receipts/ReceiptCreateForm';

const scanned: ParsedReceiptData = {
  merchantName: 'CORNER BAKERY LTD',
  amount: '3.50',
  date: '2026-03-12',
  isDateUncertain: false,
  category: 'Groceries',
};

beforeEach(() => {
  extractedData = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ retry_after_ms: 0 }) }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ReceiptCreateForm OCR autofill', () => {
  it('fills the purchase date from the scan when the user has not set one', () => {
    const { rerender } = render(<ReceiptCreateForm />);

    extractedData = scanned;
    rerender(<ReceiptCreateForm />);

    expect(screen.getByLabelText(/Purchase date/)).toHaveValue('2026-03-12');
    expect(screen.getByLabelText(/Merchant name/)).toHaveValue('CORNER BAKERY LTD');
  });

  it('keeps a date the user picked', () => {
    const { rerender } = render(<ReceiptCreateForm />);
    fireEvent.change(screen.getByLabelText(/Purchase date/), { target: { value: '2026-01-05' } });

    extractedData = scanned;
    rerender(<ReceiptCreateForm />);

    expect(screen.getByLabelText(/Purchase date/)).toHaveValue('2026-01-05');
  });

  it.each([
    ['no date was found', { date: null }, /could not read the date/],
    ['the date can be read two ways', { isDateUncertain: true }, /could be swapped/],
  ])('asks the user to check the date when %s', (_name, change, message) => {
    const { rerender } = render(<ReceiptCreateForm />);

    extractedData = { ...scanned, ...change };
    rerender(<ReceiptCreateForm />);
    expect(screen.getByText(message)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Purchase date/), { target: { value: '2026-03-12' } });
    fireEvent.change(screen.getByLabelText(/Purchase date/), { target: { value: '2026-03-11' } });
    expect(screen.queryByText(message)).toBeNull();
  });

  it('does not warn about a clear date or one the user picked', () => {
    const { rerender } = render(<ReceiptCreateForm />);
    extractedData = scanned;
    rerender(<ReceiptCreateForm />);
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Purchase date/), { target: { value: '2026-01-05' } });
    extractedData = { ...scanned, date: null };
    rerender(<ReceiptCreateForm />);
    expect(screen.queryByText(/could not read the date/)).toBeNull();
  });
});

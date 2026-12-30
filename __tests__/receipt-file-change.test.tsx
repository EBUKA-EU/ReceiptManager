import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  configure,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

// The scan code is loaded on demand, which can take a while on a busy machine.
configure({ asyncUtilTimeout: 4000 });

const extractTextFromFile = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/lib/ocr/extract-receipt-text', () => ({
  extractTextFromFile: (...args: unknown[]) => extractTextFromFile(...args),
}));

import ReceiptCreateForm from '@/components/receipts/ReceiptCreateForm';
import { useReceiptOcr } from '@/hooks/use-receipt-ocr';

const bakery = 'CORNER BAKERY LTD\nDate: 2026-03-12\nBread 3.50\nTotal $3.50';
const hardware = 'NORTH HARDWARE INC\nDate: 2026-04-20\nPaint 41.00\nTotal $41.00';
const pdf = (name: string) => new File(['x'], name, { type: 'application/pdf' });

const merchant = () => screen.getByLabelText(/Merchant name/) as HTMLInputElement;
const amount = () => screen.getByLabelText(/Amount/) as HTMLInputElement;
const date = () => screen.getByLabelText(/Purchase date/) as HTMLInputElement;
const picker = () => document.getElementById('receipt_file') as HTMLInputElement;
const choose = (file: File) => fireEvent.change(picker(), { target: { files: [file] } });

let createReply: { status: number; body: unknown };

beforeEach(() => {
  extractTextFromFile.mockReset();
  createReply = { status: 422, body: { message: 'This is not a receipt.' } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/receipts'
        ? new Response(JSON.stringify(createReply.body), { status: createReply.status })
        : new Response('{"retry_after_ms":0}')
    )
  );
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function rejectFirstReceipt() {
  extractTextFromFile.mockResolvedValueOnce(bakery);
  render(<ReceiptCreateForm />);
  choose(pdf('bakery.pdf'));
  await waitFor(() => expect(amount().value).toBe('3.50'));
  fireEvent.change(screen.getByLabelText(/Category/), { target: { value: 'Groceries' } });
  fireEvent.submit(document.querySelector('form')!);
  fireEvent.click(screen.getByText('Confirm and create'));
  await screen.findByText('This is not a receipt.');
}

describe('changing the receipt file', () => {
  it('removing a file clears its details, and the next scan fills the form', async () => {
    extractTextFromFile.mockResolvedValueOnce(bakery).mockResolvedValueOnce(hardware);
    render(<ReceiptCreateForm />);
    const today = date().value;

    choose(pdf('bakery.pdf'));
    await waitFor(() => expect(date().value).toBe('2026-03-12'));
    // A correction to the first receipt must not carry over to the second.
    fireEvent.change(merchant(), { target: { value: 'My bakery' } });

    fireEvent.click(screen.getByText('Remove'));
    expect([merchant().value, amount().value, date().value]).toEqual(['', '', today]);

    choose(pdf('hardware.pdf'));
    await waitFor(() => expect(amount().value).toBe('41.00'));
    expect(merchant().value).toBe('NORTH HARDWARE INC');
    expect(date().value).toBe('2026-04-20');
  });

  it('choosing another file without removing the first also refills the form', async () => {
    extractTextFromFile.mockResolvedValueOnce(bakery).mockResolvedValueOnce(hardware);
    render(<ReceiptCreateForm />);
    choose(pdf('bakery.pdf'));
    await waitFor(() => expect(amount().value).toBe('3.50'));

    choose(pdf('hardware.pdf'));
    await waitFor(() => expect(amount().value).toBe('41.00'));
    expect(merchant().value).toBe('NORTH HARDWARE INC');
  });

  it('keeps details typed before any file was chosen', async () => {
    extractTextFromFile.mockResolvedValueOnce(bakery);
    render(<ReceiptCreateForm />);
    fireEvent.change(merchant(), { target: { value: 'Typed first' } });
    choose(pdf('bakery.pdf'));
    await waitFor(() => expect(amount().value).toBe('3.50'));

    fireEvent.click(screen.getByText('Remove'));
    expect([merchant().value, amount().value]).toEqual(['Typed first', '']);
  });

  it('keeps the file when the file window is closed without choosing', async () => {
    extractTextFromFile.mockResolvedValueOnce(bakery);
    render(<ReceiptCreateForm />);
    choose(pdf('bakery.pdf'));
    await waitFor(() => expect(amount().value).toBe('3.50'));

    fireEvent.change(picker(), { target: { files: [] } });
    expect(screen.getByText('bakery.pdf')).toBeInTheDocument();
    expect(amount().value).toBe('3.50');
  });

  it('hides the rejection after going back, and still lets the user continue', async () => {
    await rejectFirstReceipt();
    fireEvent.click(screen.getByText('Back to edit'));

    expect(screen.queryByText('This is not a receipt.')).toBeNull();
    expect(amount().value).toBe('3.50');
    // The file is still chosen, so the browser must not ask for it again.
    expect(document.querySelector('form')!.checkValidity()).toBe(true);
  });

  it('asks for a file again once it is removed', async () => {
    await rejectFirstReceipt();
    fireEvent.click(screen.getByText('Back to edit'));
    fireEvent.click(screen.getByText('Remove'));
    expect(picker().required).toBe(true);
  });
});

describe('errors for screen readers', () => {
  it('links each error to its field and moves to the first one', () => {
    render(<ReceiptCreateForm />);
    fireEvent.submit(document.querySelector('form')!);

    expect(document.activeElement).toBe(picker());
    for (const [field, message] of [
      [picker(), 'Receipt file is required.'],
      [merchant(), 'Merchant name is required.'],
      [amount(), 'Amount is required.'],
      [screen.getByLabelText(/Category/), 'Please select a category.'],
    ] as const) {
      expect(field).toBeInvalid();
      expect(field).toHaveAccessibleDescription(message);
    }
    expect(date()).not.toHaveAttribute('aria-invalid');
  });

  it('announces a file of the wrong type', () => {
    render(<ReceiptCreateForm />);
    choose(new File(['x'], 'notes.txt', { type: 'text/plain' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Only JPG, PNG, or PDF files are allowed.');
  });
});

describe('useReceiptOcr', () => {
  it('ignores a scan that finishes after its file was removed', async () => {
    let finish!: (text: string) => void;
    extractTextFromFile.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useReceiptOcr());

    let scan!: Promise<unknown>;
    act(() => {
      scan = result.current.processFile(pdf('bakery.pdf'));
    });
    await waitFor(() => expect(extractTextFromFile).toHaveBeenCalled());
    act(() => result.current.resetOcr());
    await act(async () => {
      finish(bakery);
      await scan;
    });

    expect(result.current.extractedData).toBeNull();
    expect(result.current.isProcessing).toBe(false);
  });
});

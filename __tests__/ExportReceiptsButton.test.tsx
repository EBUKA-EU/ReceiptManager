import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExportReceiptsButton from '@/components/receipts/ExportReceiptsButton';

describe('ExportReceiptsButton', () => {
  it('sends the ticked categories with the export request', async () => {
    const fetchMock = vi.fn(
      async (_url: string) =>
        new Response(JSON.stringify({ error: 'stop here' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<ExportReceiptsButton isPro />);
    fireEvent.click(screen.getByText('Export Report'));
    expect(screen.getByText('Categories (all)')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Groceries'));
    fireEvent.click(screen.getByLabelText('Food & Dining'));
    fireEvent.click(screen.getByText('Download PDF'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const params = new URL(String(fetchMock.mock.calls[0][0]), 'https://x.test').searchParams;
    expect(params.getAll('category')).toEqual(['Groceries', 'Food & Dining']);
    expect(await screen.findByText('stop here')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});

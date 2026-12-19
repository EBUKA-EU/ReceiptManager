import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InfiniteReceiptList from '@/components/receipts/InfiniteReceiptList';
import type { ReceiptListItem } from '@/components/receipts/ReceiptList';

vi.mock('@/components/receipts/ReceiptList', () => ({
  default: ({
    initialReceipts,
    onReceiptDeleted,
  }: {
    initialReceipts: ReceiptListItem[];
    onReceiptDeleted?: (id: string) => void;
  }) => (
    <ul>
      {initialReceipts.map((receipt) => (
        <li key={receipt.id}>
          {receipt.merchant_name}
          <button type="button" onClick={() => onReceiptDeleted?.(receipt.id)}>
            Delete {receipt.merchant_name}
          </button>
        </li>
      ))}
    </ul>
  ),
}));

function receipt(id: string, merchant: string): ReceiptListItem {
  return {
    id,
    merchant_name: merchant,
    amount: 10,
    category: null,
    purchased_at: '2026-01-01',
    currency: 'USD',
  } as ReceiptListItem;
}

function pageResponse(items: ReceiptListItem[], page: number, hasMore: boolean) {
  return {
    ok: true,
    json: async () => ({ data: items, pagination: { totalCount: 10, page, pageSize: 1, hasMore } }),
  } as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  // jsdom has no IntersectionObserver; a no-op keeps loading button-driven.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const baseProps = {
  initialReceipts: [receipt('1', 'Coffee Shop')],
  totalCount: 10,
  pageSize: 1,
  query: '',
  category: '',
};

describe('InfiniteReceiptList', () => {
  it('starts only one request when load more is triggered twice quickly', async () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValue(pending.promise);
    render(<InfiniteReceiptList {...baseProps} />);

    const button = screen.getByRole('button', { name: 'Load more' });
    // Two clicks in the same tick, before React re-renders with loading=true.
    act(() => {
      button.click();
      button.click();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve(pageResponse([receipt('2', 'Bakery')], 2, true));
    });
    expect(await screen.findByText('Bakery')).toBeInTheDocument();
  });

  it('discards a response that arrives after the filter changed', async () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValue(pending.promise);
    const { rerender } = render(<InfiniteReceiptList {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));

    rerender(
      <InfiniteReceiptList
        {...baseProps}
        query="fuel"
        initialReceipts={[receipt('9', 'Gas Station')]}
      />
    );

    await act(async () => {
      pending.resolve(pageResponse([receipt('2', 'Old Filter Result')], 2, true));
    });

    expect(screen.getByText('Gas Station')).toBeInTheDocument();
    expect(screen.queryByText('Old Filter Result')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Load more' })).not.toBeDisabled()
    );
  });

  it('keeps a deleted receipt gone and continues from the receipts shown', async () => {
    fetchMock.mockResolvedValue(pageResponse([receipt('3', 'Bookshop')], 2, true));
    render(
      <InfiniteReceiptList
        {...baseProps}
        initialReceipts={[receipt('1', 'Coffee Shop'), receipt('2', 'Bakery')]}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete Bakery' }));
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('Bookshop')).toBeInTheDocument();
    expect(screen.queryByText('Bakery')).not.toBeInTheDocument();
    // One receipt is left on screen, so the next request starts after it.
    expect(String(fetchMock.mock.calls[0][0])).toContain('offset=1');
    expect(screen.getByText(/Showing 2 of 9 receipts/)).toBeInTheDocument();
  });
});

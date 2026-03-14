import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReceiptModerationList, {
  type ModerationReceipt,
} from '@/components/admin/ReceiptModerationList';

const mockReceipts: ModerationReceipt[] = [
  {
    id: 'r1',
    user_id: 'u1',
    owner_name: 'Alice',
    merchant_name: 'Walmart',
    amount: 42.5,
    currency: 'USD',
    category: 'Groceries',
    purchased_at: '2025-01-15T00:00:00Z',
    created_at: '2025-01-15T10:00:00Z',
    deleted_at: null,
    deleted_by: null,
    delete_reason: null,
  },
  {
    id: 'r2',
    user_id: 'u2',
    owner_name: 'Bob',
    merchant_name: 'Amazon',
    amount: 99.99,
    currency: 'USD',
    category: 'Electronics',
    purchased_at: '2025-01-10T00:00:00Z',
    created_at: '2025-01-10T10:00:00Z',
    deleted_at: '2025-01-12T10:00:00Z',
    deleted_by: 'admin1',
    delete_reason: 'Duplicate entry',
  },
];

describe('ReceiptModerationList', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all receipts by default', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    expect(screen.getByText('Walmart')).toBeInTheDocument();
    expect(screen.getByText('Amazon')).toBeInTheDocument();
  });

  it('shows filter tabs with counts', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    expect(screen.getByText('All (2)')).toBeInTheDocument();
    expect(screen.getByText('Active (1)')).toBeInTheDocument();
    expect(screen.getByText('Deleted (1)')).toBeInTheDocument();
  });

  it('filters to active receipts only', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Active (1)'));
    expect(screen.getByText('Walmart')).toBeInTheDocument();
    expect(screen.queryByText('Amazon')).not.toBeInTheDocument();
  });

  it('filters to deleted receipts only', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Deleted (1)'));
    expect(screen.queryByText('Walmart')).not.toBeInTheDocument();
    expect(screen.getByText('Amazon')).toBeInTheDocument();
  });

  it('shows Delete button for active receipts', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });

  it('shows Restore button for deleted receipts', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    expect(screen.getByText('Restore')).toBeInTheDocument();
  });

  it('shows status badges', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Deleted')).toBeInTheDocument();
  });

  it('opens delete modal when Delete is clicked', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.getByText('Soft-Delete Receipt')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter the reason for deletion…')).toBeInTheDocument();
  });

  it('disables confirm delete button when reason is empty', () => {
    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Delete'));
    expect(screen.getByText('Confirm Delete')).toBeDisabled();
  });

  it('calls soft-delete API and updates state on success', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ message: 'ok' }),
    });

    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Delete'));

    const textarea = screen.getByPlaceholderText('Enter the reason for deletion…');
    fireEvent.change(textarea, { target: { value: 'Policy violation' } });

    fireEvent.click(screen.getByText('Confirm Delete'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/receipts/r1/delete',
        expect.objectContaining({ method: 'POST' })
      );
    });

    // After deletion, Walmart should show as deleted
    await waitFor(() => {
      expect(screen.getAllByText('Deleted').length).toBeGreaterThanOrEqual(2);
    });
  });

  it('calls restore API and updates state on success', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ message: 'ok' }),
    });

    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Restore'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/receipts/r2/restore',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('shows error on API failure', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Permission denied' }),
    });

    render(<ReceiptModerationList initialReceipts={mockReceipts} />);
    fireEvent.click(screen.getByText('Restore'));

    await waitFor(() => {
      expect(screen.getByText('Permission denied')).toBeInTheDocument();
    });
  });

  it('renders empty state when no receipts match filter', () => {
    render(<ReceiptModerationList initialReceipts={[]} />);
    expect(screen.getByText('No receipts match the current filter.')).toBeInTheDocument();
  });
});

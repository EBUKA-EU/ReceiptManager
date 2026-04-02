import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ContactMessageActions from '@/components/admin/ContactMessageActions';

const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe('ContactMessageActions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRefresh.mockClear();
  });

  it('renders "Mark as Resolved" when status is new', () => {
    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    expect(screen.getByRole('button', { name: 'Mark as Resolved' })).toBeInTheDocument();
  });

  it('renders "Mark as New" when status is resolved', () => {
    render(<ContactMessageActions messageId="msg-1" currentStatus="resolved" />);
    expect(screen.getByRole('button', { name: 'Mark as New' })).toBeInTheDocument();
  });

  it('toggles button label to "Mark as New" after successful resolve', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { id: 'msg-1', status: 'resolved' } }),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mark as New' })).toBeInTheDocument();
    });
  });

  it('toggles button label to "Mark as Resolved" after successful unresolve', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { id: 'msg-1', status: 'new' } }),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="resolved" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as New' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mark as Resolved' })).toBeInTheDocument();
    });
  });

  it('calls PATCH /api/admin/contact-messages/[id] with correct body', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(<ContactMessageActions messageId="msg-42" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/contact-messages/msg-42',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'resolved' }),
        })
      );
    });
  });

  it('calls router.refresh() after a successful toggle', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it('surfaces server error message on API failure', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Contact message not found.' }),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.getByText('Contact message not found.')).toBeInTheDocument();
    });
  });

  it('shows fallback error message when API returns no message', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({}),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.getByText('Failed to update status.')).toBeInTheDocument();
    });
  });

  it('does not call router.refresh() on failure', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Error' }),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.getByText('Error')).toBeInTheDocument();
    });

    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('keeps original status after a failed toggle', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Error' }),
    });

    render(<ContactMessageActions messageId="msg-1" currentStatus="new" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Resolved' }));

    await waitFor(() => {
      expect(screen.getByText('Error')).toBeInTheDocument();
    });

    // Button label should remain "Mark as Resolved" — status not changed
    expect(screen.getByRole('button', { name: 'Mark as Resolved' })).toBeInTheDocument();
  });
});

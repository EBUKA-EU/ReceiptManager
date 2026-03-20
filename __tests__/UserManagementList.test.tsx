import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import UserManagementList, { type ManagedUser } from '@/components/admin/UserManagementList';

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

const mockUsers: ManagedUser[] = [
  {
    id: 'u1',
    full_name: 'Alice User',
    role: 'user',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z',
  },
  {
    id: 'u2',
    full_name: 'Bob Admin',
    role: 'admin',
    created_at: '2025-01-02T00:00:00Z',
    updated_at: '2025-01-02T00:00:00Z',
  },
  {
    id: 'u3',
    full_name: 'Charlie Owner',
    role: 'owner',
    created_at: '2025-01-03T00:00:00Z',
    updated_at: '2025-01-03T00:00:00Z',
  },
];

describe('UserManagementList - as admin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders user list', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="admin" />);
    expect(screen.getByText('Alice User')).toBeInTheDocument();
    expect(screen.getByText('Bob Admin')).toBeInTheDocument();
  });

  it('shows Edit button for regular users when actor is admin', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="admin" />);
    // Only Alice (user role) should have edit
    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(1);
  });

  it('does not show role management buttons for admin actor', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="admin" />);
    expect(screen.queryByText('Grant Admin')).not.toBeInTheDocument();
    expect(screen.queryByText('Revoke Admin')).not.toBeInTheDocument();
  });

  it('shows role badges', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="admin" />);
    expect(screen.getByText('user')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
  });
});

describe('UserManagementList - as owner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Edit button for all users (owner can edit anyone)', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(3);
  });

  it('shows Grant Admin for regular users', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    expect(screen.getByText('Grant Admin')).toBeInTheDocument();
  });

  it('shows Revoke Admin for admin users', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    expect(screen.getByText('Revoke Admin')).toBeInTheDocument();
  });

  it('does not show role button for owner user', () => {
    // Owner cannot change their own role, and owner role has no grant/revoke
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    // Charlie is owner — should not have Grant/Revoke buttons
    const grantButtons = screen.getAllByText('Grant Admin');
    const revokeButtons = screen.getAllByText('Revoke Admin');
    expect(grantButtons).toHaveLength(1); // only for Alice
    expect(revokeButtons).toHaveLength(1); // only for Bob
  });

  it('opens edit modal on Edit click', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    const editButtons = screen.getAllByText('Edit');
    fireEvent.click(editButtons[0]);
    expect(screen.getByText('Edit User')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Alice User')).toBeInTheDocument();
  });

  it('calls PATCH API on edit save', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    const editButtons = screen.getAllByText('Edit');
    fireEvent.click(editButtons[0]);

    const input = screen.getByDisplayValue('Alice User');
    fireEvent.change(input, { target: { value: 'Alice Updated' } });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/users/u1',
        expect.objectContaining({ method: 'PATCH' })
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Alice Updated')).toBeInTheDocument();
    });
  });

  it('opens role change confirmation modal', () => {
    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    fireEvent.click(screen.getByText('Grant Admin'));
    expect(screen.getByText('Grant Admin Role')).toBeInTheDocument();
  });

  it('calls role API on confirm grant', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    fireEvent.click(screen.getByText('Grant Admin'));

    // Click confirm in modal - the button text in the modal is also "Grant Admin"
    const confirmButtons = screen.getAllByText('Grant Admin');
    fireEvent.click(confirmButtons[confirmButtons.length - 1]); // last one is the modal button

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/users/u1/role',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('shows error on API failure', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Server error' }),
    });

    render(<UserManagementList initialUsers={mockUsers} actorRole="owner" />);
    fireEvent.click(screen.getByText('Grant Admin'));
    const confirmButtons = screen.getAllByText('Grant Admin');
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Server error')).toBeInTheDocument();
    });
  });

  it('renders empty state', () => {
    render(<UserManagementList initialUsers={[]} actorRole="owner" />);
    expect(screen.getByText('No users to display.')).toBeInTheDocument();
  });
});

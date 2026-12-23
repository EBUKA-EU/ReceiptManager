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
    email: 'alice@example.com',
    role: 'user',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z',
  },
  {
    id: 'u2',
    full_name: 'Bob Admin',
    email: 'bob@example.com',
    role: 'admin',
    created_at: '2025-01-02T00:00:00Z',
    updated_at: '2025-01-02T00:00:00Z',
  },
  {
    id: 'u3',
    full_name: 'Charlie Owner',
    email: 'charlie@example.com',
    role: 'owner',
    created_at: '2025-01-03T00:00:00Z',
    updated_at: '2025-01-03T00:00:00Z',
  },
];

describe('UserManagementList - user management mode', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders user list', () => {
    render(<UserManagementList initialUsers={mockUsers} />);
    expect(screen.getByText('Alice User')).toBeInTheDocument();
    expect(screen.getByText('Bob Admin')).toBeInTheDocument();
  });

  it('shows email addresses', () => {
    render(<UserManagementList initialUsers={mockUsers} />);
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('bob@example.com')).toBeInTheDocument();
  });

  it('shows Edit button for all listed users', () => {
    render(<UserManagementList initialUsers={mockUsers} />);
    const editButtons = screen.getAllByText('Edit');
    expect(editButtons).toHaveLength(3);
  });

  it('does not show role management buttons by default', () => {
    render(<UserManagementList initialUsers={mockUsers} />);
    expect(screen.queryByText('Grant Admin')).not.toBeInTheDocument();
    expect(screen.queryByText('Revoke Admin')).not.toBeInTheDocument();
  });

  it('opens edit modal on Edit click', () => {
    render(<UserManagementList initialUsers={mockUsers} />);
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

    render(<UserManagementList initialUsers={mockUsers} />);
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

  it('renders empty state', () => {
    render(<UserManagementList initialUsers={[]} />);
    expect(screen.getByText('No users to display.')).toBeInTheDocument();
  });
});

describe('UserManagementList - role management mode', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows role badges when role actions are enabled', () => {
    render(<UserManagementList initialUsers={mockUsers} enableRoleActions />);
    expect(screen.getByText('user')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
  });

  it('opens role change confirmation modal', () => {
    render(<UserManagementList initialUsers={mockUsers} enableRoleActions />);
    fireEvent.click(screen.getByText('Grant Admin'));
    expect(screen.getByText('Grant Admin Role')).toBeInTheDocument();
  });

  it('calls role API on confirm grant', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(<UserManagementList initialUsers={mockUsers} enableRoleActions />);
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

    render(<UserManagementList initialUsers={mockUsers} enableRoleActions />);
    fireEvent.click(screen.getByText('Grant Admin'));
    const confirmButtons = screen.getAllByText('Grant Admin');
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Server error')).toBeInTheDocument();
    });
  });
});

describe('UserManagementList - plan actions', () => {
  const planUsers: ManagedUser[] = [
    { ...mockUsers[0], plan: 'free' },
    { ...mockUsers[1], plan: 'pro' },
    { ...mockUsers[2], id: 'u4', full_name: 'Dana Paying', plan: 'pro', paysWithStripe: true },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    mockRefresh.mockClear();
  });

  it('offers Grant Pro and Remove Pro, but not for Stripe subscribers', () => {
    render(<UserManagementList initialUsers={planUsers} enableRoleActions enablePlanActions />);
    expect(screen.getAllByRole('button', { name: 'Grant Pro' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Remove Pro' })).toHaveLength(1);
    expect(screen.getByText('Pro (Stripe)')).toBeInTheDocument();
  });

  it('hides plan actions unless enabled', () => {
    render(<UserManagementList initialUsers={planUsers} enableRoleActions />);
    expect(screen.queryByRole('button', { name: 'Grant Pro' })).not.toBeInTheDocument();
  });

  it('grants Pro after confirmation', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ plan: 'pro' }), { status: 200 }));

    render(<UserManagementList initialUsers={planUsers} enableRoleActions enablePlanActions />);
    fireEvent.click(screen.getByRole('button', { name: 'Grant Pro' }));
    expect(screen.getByText(/will get every Pro feature for free/)).toBeInTheDocument();

    const confirm = screen.getAllByRole('button', { name: 'Grant Pro' }).at(-1)!;
    fireEvent.click(confirm);

    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/users/u1/plan',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'grant' }) })
    );
    expect(screen.getAllByRole('button', { name: 'Remove Pro' })).toHaveLength(2);
  });
});

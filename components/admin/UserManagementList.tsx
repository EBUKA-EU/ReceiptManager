'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export type ManagedUser = {
  id: string;
  full_name: string | null;
  role: string;
  created_at: string;
  updated_at: string;
};

type Props = {
  initialUsers: ManagedUser[];
  actorRole: 'admin' | 'owner';
};

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function UserManagementList({ initialUsers, actorRole }: Props) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState('');

  // Role modal state (owner only)
  const [roleTarget, setRoleTarget] = useState<ManagedUser | null>(null);

  async function handleEditSave() {
    if (!editTarget || !editName.trim()) return;

    setActionLoading(editTarget.id);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: editName.trim() }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to update user.');
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === editTarget.id ? { ...u, full_name: editName.trim() } : u))
      );
      setEditTarget(null);
      setEditName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRoleChange(userId: string, action: 'grant' | 'revoke') {
    setActionLoading(userId);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, role: 'admin' }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to update role.');
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, role: action === 'grant' ? 'admin' : 'user' } : u
        )
      );
      setRoleTarget(null);

      // Refresh server-rendered owner dashboard sections so users move between
      // admin/user groupings immediately without requiring a manual page reload.
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div>
      {/* Error display */}
      {actionError && (
        <div className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Users table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="pb-3 font-medium text-muted-foreground">Name</th>
              <th className="pb-3 font-medium text-muted-foreground">Role</th>
              <th className="pb-3 font-medium text-muted-foreground">Joined</th>
              <th className="pb-3 font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length > 0 ? (
              users.map((profile) => {
                const isAdminOrOwner = profile.role === 'admin' || profile.role === 'owner';
                const canEdit = actorRole === 'owner' || !isAdminOrOwner;
                const canChangeRole = actorRole === 'owner' && profile.role !== 'owner';

                return (
                  <tr key={profile.id} className="border-b border-border last:border-0">
                    <td className="py-3 text-foreground">
                      {profile.full_name?.trim() || 'Unnamed user'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${
                          isAdminOrOwner
                            ? 'bg-primary/10 text-primary'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {profile.role}
                      </span>
                    </td>
                    <td className="py-3 text-muted-foreground">{formatDate(profile.created_at)}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        {canEdit && (
                          <button
                            onClick={() => {
                              setEditTarget(profile);
                              setEditName(profile.full_name ?? '');
                            }}
                            className="rounded-lg bg-muted px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
                          >
                            Edit
                          </button>
                        )}
                        {canChangeRole && (
                          <button
                            onClick={() => setRoleTarget(profile)}
                            disabled={actionLoading === profile.id}
                            className="rounded-lg bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
                          >
                            {profile.role === 'admin' ? 'Revoke Admin' : 'Grant Admin'}
                          </button>
                        )}
                        {!canEdit && !canChangeRole && (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="py-4 text-muted-foreground" colSpan={4}>
                  No users to display.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit name modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">Edit User</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Update profile for <strong>{editTarget.full_name?.trim() || 'Unnamed user'}</strong>
            </p>
            <label className="mt-4 block text-sm font-medium text-foreground">
              Full Name
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm text-foreground"
                placeholder="Enter full name…"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setEditTarget(null);
                  setEditName('');
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSave}
                disabled={!editName.trim() || actionLoading === editTarget.id}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {actionLoading === editTarget.id ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role change confirmation modal (owner only) */}
      {roleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-foreground">
              {roleTarget.role === 'admin' ? 'Revoke Admin Role' : 'Grant Admin Role'}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {roleTarget.role === 'admin'
                ? `This will demote ${roleTarget.full_name?.trim() || 'this user'} from admin to regular user.`
                : `This will promote ${roleTarget.full_name?.trim() || 'this user'} to admin, granting elevated permissions.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setRoleTarget(null)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleRoleChange(roleTarget.id, roleTarget.role === 'admin' ? 'revoke' : 'grant')
                }
                disabled={actionLoading === roleTarget.id}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                  roleTarget.role === 'admin'
                    ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                }`}
              >
                {actionLoading === roleTarget.id
                  ? 'Processing…'
                  : roleTarget.role === 'admin'
                    ? 'Revoke Admin'
                    : 'Grant Admin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import type { AppRole } from '@/lib/supabase/types';

export type UserTableRow = {
  id: string;
  full_name: string | null;
  email: string;
  role: AppRole;
  receipt_count: number;
  created_at: string;
};

type Props = {
  users: UserTableRow[];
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

export default function UsersTable({ users }: Props) {
  if (users.length === 0) {
    return <p className="text-sm text-muted-foreground">No users found.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="pb-3 font-medium text-muted-foreground">Name</th>
            <th className="pb-3 font-medium text-muted-foreground">Email</th>
            <th className="pb-3 font-medium text-muted-foreground">Role</th>
            <th className="pb-3 font-medium text-muted-foreground">Receipts</th>
            <th className="pb-3 font-medium text-muted-foreground">Joined</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id} className="border-b border-border last:border-0">
              <td className="py-3 text-foreground">{user.full_name?.trim() || 'Unnamed user'}</td>
              <td className="py-3 text-muted-foreground">{user.email}</td>
              <td className="py-3">
                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${
                    user.role === 'owner'
                      ? 'bg-yellow-500/10 text-yellow-600'
                      : user.role === 'admin'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {user.role}
                </span>
              </td>
              <td className="py-3 text-muted-foreground">{user.receipt_count}</td>
              <td className="py-3 text-muted-foreground">{formatDate(user.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

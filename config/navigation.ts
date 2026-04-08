// Config-driven navigation for the dashboard sidebar.
// Each group has a minRole — the sidebar filters groups by the current user's role.

import {
  Activity,
  ClipboardList,
  CreditCard,
  Crown,
  FileSearch,
  LayoutDashboard,
  Mail,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppRole } from '@/lib/supabase/types';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
  minRole: AppRole;
};

export const navigationGroups: NavGroup[] = [
  {
    title: 'My Dashboard',
    minRole: 'user',
    items: [
      { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
      { label: 'Receipts', href: '/dashboard/receipts', icon: Receipt },
      { label: 'My Activities', href: '/dashboard/activity', icon: Activity },
      { label: 'Subscription', href: '/dashboard/subscription', icon: CreditCard },
      { label: 'Profile', href: '/dashboard/profile', icon: User },
      { label: 'Settings', href: '/dashboard/settings', icon: Settings },
    ],
  },
  {
    title: 'Administration',
    minRole: 'admin',
    items: [
      { label: 'Admin Overview', href: '/admin/dashboard', icon: ShieldCheck },
      { label: 'Receipt Moderation', href: '/admin/receipts', icon: ClipboardList },
      { label: 'Users', href: '/admin/users', icon: Users },
      { label: 'User Management', href: '/admin/user-management', icon: UserCheck },
      { label: 'Activity Feed', href: '/admin/activity', icon: Activity },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: FileSearch },
      { label: 'Contact Messages', href: '/admin/contact-messages', icon: Mail },
    ],
  },
  {
    title: 'Owner Controls',
    minRole: 'owner',
    items: [
      { label: 'Owner Overview', href: '/owner/dashboard', icon: Crown },
      { label: 'Team Members', href: '/owner/team-members', icon: Users },
      { label: 'Role Management', href: '/admin/owner/role-management', icon: Shield },
      { label: 'Admin Accounts', href: '/admin/owner/admin-accounts', icon: UserCheck },
    ],
  },
];

// Role hierarchy: owner > admin > user
const ROLE_LEVEL: Record<AppRole, number> = {
  user: 0,
  admin: 1,
  owner: 2,
};

/**
 * Returns only the navigation groups visible to the specified role.
 * Groups with minRole 'admin' are shown to admins and owners.
 * Groups with minRole 'owner' are shown only to owners.
 */
export function getNavGroupsForRole(role: AppRole): NavGroup[] {
  const userLevel = ROLE_LEVEL[role] ?? 0;
  return navigationGroups.filter((group) => (ROLE_LEVEL[group.minRole] ?? 0) <= userLevel);
}

'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { getNavGroupsForRole } from '@/config/navigation';
import type { AppRole } from '@/lib/supabase/types';
import { Menu, X, LogOut, ChevronRight, PanelLeftClose, PanelLeftOpen, Camera } from 'lucide-react';
import Navbar from '@/components/layout/Navbar';

type DashboardShellProps = {
  role: AppRole;
  userEmail: string;
  children: React.ReactNode;
};

// Role badge styling per role
const ROLE_BADGE: Record<AppRole, { label: string; className: string }> = {
  user: { label: 'User', className: 'bg-muted text-muted-foreground' },
  admin: { label: 'Admin', className: 'bg-primary/10 text-primary' },
  owner: { label: 'Owner', className: 'bg-amber-500/10 text-amber-600' },
};

export default function DashboardShell({ role, userEmail, children }: DashboardShellProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const navGroups = getNavGroupsForRole(role);
  const badge = ROLE_BADGE[role] ?? ROLE_BADGE.user;
  const userInitial = userEmail.charAt(0).toUpperCase() || 'U';

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    // Clear session cookies
    document.cookie = 'rm_remember_choice=; path=/; max-age=0';
    document.cookie = 'rm_ephemeral_session=; path=/; max-age=0';
    document.cookie = 'rm_last_activity_at=; path=/; max-age=0';
    router.push('/login');
    router.refresh();
  }

  function isActive(href: string) {
    // Exact match for root dashboard routes to avoid highlighting parent on child pages
    if (href === '/dashboard' || href === '/admin/dashboard' || href === '/owner/dashboard') {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Sidebar profile */}
      <div
        className={cn(
          'border-b border-border px-4 py-5 transition-all',
          isSidebarCollapsed ? 'flex justify-center px-2' : ''
        )}
      >
        <div className="flex w-full justify-center">
          <div className="relative">
            <div
              className={cn(
                'flex items-center justify-center rounded-full border border-dashed border-border bg-muted font-semibold text-muted-foreground',
                isSidebarCollapsed ? 'h-14 w-14 text-lg' : 'h-24 w-24 text-2xl'
              )}
            >
              {userInitial}
            </div>
            <button
              type="button"
              className="absolute -bottom-1 -right-1 rounded-full border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Upload avatar"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.title} className="mb-6">
            {!isSidebarCollapsed && (
              <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.title}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setIsMobileOpen(false)}
                      className={cn(
                        'flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isSidebarCollapsed ? 'justify-center' : 'gap-3',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )}
                      aria-current={active ? 'page' : undefined}
                      title={isSidebarCollapsed ? item.label : undefined}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!isSidebarCollapsed && item.label}
                      {active && !isSidebarCollapsed && (
                        <ChevronRight className="ml-auto h-3 w-3 opacity-60" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer: user info + sign out */}
      <div className="border-t border-border p-4">
        {!isSidebarCollapsed && (
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">{userEmail}</p>
              <span
                className={cn(
                  'mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs',
                  badge.className
                )}
              >
                {badge.label}
              </span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className={cn(
            'flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            isSidebarCollapsed ? 'justify-center' : 'gap-2'
          )}
          title={isSidebarCollapsed ? 'Sign out' : undefined}
        >
          <LogOut className="h-4 w-4" />
          {!isSidebarCollapsed && 'Sign out'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {/* ---- Global Navbar ---- */}
      <Navbar initialIsAuthenticated={true} hideProfile />

      {/* ---- Below-nav: sidebar + content ---- */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* ---- Desktop sidebar ---- */}
        <aside
          className={cn(
            'relative hidden shrink-0 border-r border-border transition-[width] duration-200 md:flex md:flex-col',
            isSidebarCollapsed ? 'w-20' : 'w-64'
          )}
        >
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((current) => !current)}
            className="absolute -right-3 top-6 z-10 rounded-full border border-border bg-background p-1.5 text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
            aria-label={isSidebarCollapsed ? 'Open sidebar' : 'Close sidebar'}
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          {sidebarContent}
        </aside>

        {/* ---- Mobile drawer backdrop ---- */}
        {isMobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            aria-hidden="true"
            onClick={() => setIsMobileOpen(false)}
          />
        )}

        {/* ---- Mobile drawer ---- */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-64 border-r border-border bg-background transition-transform duration-200 md:hidden',
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          )}
          aria-label="Navigation drawer"
        >
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="absolute right-3 top-3 rounded-lg p-2 text-muted-foreground hover:bg-muted"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
          {sidebarContent}
        </aside>

        {/* ---- Content area ---- */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Mobile top bar */}
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background px-4 md:hidden">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              href="/dashboard"
              className="flex items-center gap-2 font-semibold text-foreground"
            >
              <span>🧾</span>
              <span className="text-sm">Receipt Manager</span>
            </Link>
            <div className="w-9" /> {/* balance the hamburger button */}
          </header>

          {/* Scrollable page content */}
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </div>
  );
}

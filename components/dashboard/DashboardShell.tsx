'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { getNavGroupsForRole } from '@/config/navigation';
import type { AppRole } from '@/lib/supabase/types';
import {
  BadgeDollarSign,
  ChevronDown,
  ChevronRight,
  Home,
  Info,
  LogOut,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  User,
  X,
} from 'lucide-react';
import Navbar from '@/components/layout/Navbar';

type DashboardShellProps = {
  role: AppRole;
  userEmail: string;
  userFullName: string;
  avatarUrl?: string | null;
  children: React.ReactNode;
};

// Role badge styling per role
const ROLE_BADGE: Record<AppRole, { label: string; className: string }> = {
  user: { label: 'User', className: 'bg-muted text-muted-foreground' },
  admin: { label: 'Admin', className: 'bg-primary/10 text-primary' },
  owner: { label: 'Owner', className: 'bg-amber-500/10 text-amber-600' },
};

export default function DashboardShell({
  role,
  userEmail,
  userFullName,
  avatarUrl = null,
  children,
}: DashboardShellProps) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileAccountOpen, setIsMobileAccountOpen] = useState(false);
  const [mobileGroupState, setMobileGroupState] = useState<Record<string, boolean>>({});
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const navGroups = getNavGroupsForRole(role);
  const mobileNavGroups = navGroups.map((group) => ({
    ...group,
    items:
      group.title === 'My Dashboard'
        ? group.items.filter(
            (item) => item.href !== '/dashboard/profile' && item.href !== '/dashboard/settings'
          )
        : group.items,
  }));
  const badge = ROLE_BADGE[role] ?? ROLE_BADGE.user;
  const userInitials =
    userFullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((namePart) => namePart.charAt(0).toUpperCase())
      .join('') ||
    userEmail.slice(0, 2).toUpperCase() ||
    'U';

  const mobilePrimaryLinks = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Pricing', href: '/pricing', icon: BadgeDollarSign },
    { label: 'About', href: '/about', icon: Info },
  ];
  const notificationHref = role === 'user' ? '/dashboard/activity' : '/admin/activity';

  function closeMobilePanels() {
    setIsMobileSidebarOpen(false);
    setIsMobileAccountOpen(false);
  }

  async function handleSignOut() {
    closeMobilePanels();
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
          'border-b border-border transition-all',
          isSidebarCollapsed
            ? 'flex justify-center px-2 py-5'
            : 'overflow-hidden bg-gradient-to-b from-muted/70 via-muted/35 to-background'
        )}
      >
        <div
          className={cn(
            'flex w-full justify-center',
            isSidebarCollapsed ? '' : 'h-40 items-center'
          )}
        >
          <div
            className={cn(
              'relative flex items-center justify-center',
              isSidebarCollapsed ? '' : 'h-full w-full bg-slate-200/70 px-4 dark:bg-gray-900'
            )}
          >
            <div
              className={cn(
                'overflow-hidden rounded-full border border-border bg-muted font-semibold text-muted-foreground shadow-sm',
                'flex items-center justify-center',
                isSidebarCollapsed ? 'h-14 w-14 text-lg' : 'h-40 w-40 text-3xl'
              )}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="Your avatar" className="h-full w-full object-cover" />
              ) : (
                userInitials
              )}
            </div>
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
                      onClick={closeMobilePanels}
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
              {userInitials}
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
      <Navbar
        initialIsAuthenticated={true}
        hideProfile
        mobileMode="dashboard"
        onOpenSidebar={() => setIsMobileSidebarOpen(true)}
        onOpenAccount={() => setIsMobileAccountOpen(true)}
        notificationHref={notificationHref}
        userInitials={userInitials}
        userAvatarUrl={avatarUrl}
      />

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

        {/* ---- Mobile marketing + dashboard drawer ---- */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-full max-w-sm overflow-y-auto border-r border-border bg-gradient-to-b from-emerald-50 via-background to-slate-100 p-4 transition-transform duration-200 dark:from-emerald-950/40 dark:via-background dark:to-slate-950 md:hidden',
            isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          )}
          aria-label="Mobile navigation drawer"
        >
          <div className="flex items-center justify-between border-b border-border pb-4">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Menu
            </p>
            <button
              type="button"
              onClick={closeMobilePanels}
              className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3 py-5 text-center">
            {mobilePrimaryLinks.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobilePanels}
                  className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="border-t border-border pt-5">
            <p className="mb-3 text-center text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Dashboard Links
            </p>

            <div className="space-y-3">
              {mobileNavGroups.map((group) => {
                const isGroupActive = group.items.some((item) => isActive(item.href));
                const isGroupOpen = mobileGroupState[group.title] ?? isGroupActive;

                return (
                  <details
                    key={group.title}
                    open={isGroupOpen}
                    onToggle={(event) => {
                      const nextOpen = (event.currentTarget as HTMLDetailsElement).open;
                      setMobileGroupState((current) => ({
                        ...current,
                        [group.title]: nextOpen,
                      }));
                    }}
                    className="rounded-2xl border border-border bg-muted/20"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-foreground">
                      <span>{group.title}</span>
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    </summary>

                    <div className="space-y-1 px-3 pb-3">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={closeMobilePanels}
                            className={cn(
                              'flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                              active
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-background hover:text-foreground'
                            )}
                          >
                            <Icon className="h-4 w-4" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        </aside>

        {/* ---- Mobile account overlay ---- */}
        {isMobileAccountOpen && (
          <section className="fixed inset-0 z-50 overflow-y-auto bg-gradient-to-b from-emerald-50 via-background to-slate-100 p-4 dark:from-emerald-950/40 dark:via-background dark:to-slate-950 md:hidden">
            <div className="mx-auto max-w-sm">
              <div className="flex items-center justify-between pb-6">
                <button
                  type="button"
                  onClick={closeMobilePanels}
                  className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Close account menu"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-semibold text-foreground">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="Your avatar" className="h-full w-full object-cover" />
                  ) : (
                    userInitials
                  )}
                </div>
              </div>

              <div className="mb-6 rounded-2xl border border-border bg-muted/20 p-5 text-center">
                <p className="text-lg font-semibold text-foreground">
                  {userFullName || 'Receipt Manager User'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{userEmail}</p>
                <span
                  className={cn(
                    'mt-3 inline-flex rounded-full px-3 py-1 text-xs font-medium',
                    badge.className
                  )}
                >
                  {badge.label}
                </span>
              </div>

              <div className="space-y-3">
                <Link
                  href="/dashboard/profile"
                  onClick={closeMobilePanels}
                  className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <User className="h-4 w-4" />
                  Profile
                </Link>
                <Link
                  href="/dashboard/settings"
                  onClick={closeMobilePanels}
                  className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <Link
                  href="/contact"
                  onClick={closeMobilePanels}
                  className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Mail className="h-4 w-4" />
                  Contact
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ---- Content area ---- */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Scrollable page content */}
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </div>
  );
}

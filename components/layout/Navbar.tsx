// =============================================================================
// NAVBAR COMPONENT
// =============================================================================
// The main navigation bar displayed at the top of every page.
//
// STUDENT: Update this component with your app's branding and navigation:
//   - Replace the placeholder logo with your own
//   - Update navigation links to match your routes
//   - Style to match your design system
//   - The mobile menu uses a checkbox hack — no JavaScript required!
//     (You may replace this with a React state-based menu if you prefer)
//
// This is a Client Component because it uses interactive state for the
// mobile menu. See /docs/performance.md for Server vs Client Components.
// =============================================================================

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import ThemeToggle from '@/components/theme/ThemeToggle';
import { Bell, Menu, X } from 'lucide-react';

export default function Navbar({
  initialIsAuthenticated,
  hideProfile = false,
  mobileMode = 'default',
  onOpenSidebar,
  onOpenAccount,
  notificationHref = '/dashboard/activity',
  userInitials = 'U',
  userAvatarUrl = null,
}: {
  initialIsAuthenticated: boolean;
  hideProfile?: boolean;
  mobileMode?: 'default' | 'dashboard';
  onOpenSidebar?: () => void;
  onOpenAccount?: () => void;
  notificationHref?: string;
  userInitials?: string;
  userAvatarUrl?: string | null;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(initialIsAuthenticated);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createBrowserSupabaseClient();

  // On the reset-password page a session exists (needed by updateUser) but
  // the navbar must hide authenticated links so the user completes the reset.
  const isPasswordResetPage = pathname === '/reset-password';

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setIsAuthenticated(Boolean(data.session) && !isPasswordResetPage);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(Boolean(session) && !isPasswordResetPage);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, isPasswordResetPage]);

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    setSignOutError(null);

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw error;
      }

      setIsAuthenticated(false);
      document.cookie = 'rm_remember_choice=; path=/; max-age=0; samesite=lax';
      document.cookie = 'rm_ephemeral_session=; path=/; max-age=0; samesite=lax';
      document.cookie = 'rm_last_activity_at=; path=/; max-age=0; samesite=lax';
      setMobileMenuOpen(false);
      router.push('/');
      router.refresh();
    } catch (error) {
      console.error('Sign-out failed:', error);
      setSignOutError('Could not log out right now. Please try again.');
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* --- Logo --- */}
          <Link
            href="/"
            className={
              mobileMode === 'dashboard'
                ? 'hidden items-center gap-2 md:flex'
                : 'flex items-center gap-2'
            }
          >
            <Image src="/logo.svg" alt="Receipt Manager logo" width={200} height={40} priority />
          </Link>

          {mobileMode === 'dashboard' && (
            <div className="flex w-full items-center justify-between md:hidden">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="inline-flex items-center justify-center rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  onClick={onOpenSidebar}
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-6 w-6" />
                </button>
                {isAuthenticated && (
                  <span className="text-lg font-black tracking-[0.18em] text-primary">RM</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={notificationHref}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                  aria-label="View notifications"
                >
                  <Bell className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-semibold text-foreground transition-colors hover:bg-muted/80"
                  aria-label="Open account menu"
                >
                  {userAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={userAvatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      aria-hidden="true"
                    />
                  ) : (
                    userInitials
                  )}
                </button>
              </div>
            </div>
          )}

          {/* --- Desktop Navigation --- */}
          <div className="hidden items-center gap-8 md:flex">
            <Link
              href="/"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Home
            </Link>
            <Link
              href="/pricing"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Pricing
            </Link>
            <Link
              href="/about"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              About
            </Link>
            <Link
              href="/contact"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Contact
            </Link>
          </div>

          {/* --- Desktop Auth Buttons --- */}
          <div className="hidden items-center gap-4 md:flex">
            {isAuthenticated ? (
              <>
                <Link
                  href={notificationHref}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="View notifications"
                >
                  <Bell className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Dashboard
                </Link>
                {!hideProfile && (
                  <Link
                    href="/dashboard/profile"
                    className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Profile
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isLoggingOut}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoggingOut ? 'Logging out...' : 'Log out'}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Sign up
                </Link>
              </>
            )}
            <ThemeToggle />
          </div>

          {/* --- Mobile Menu Button --- */}
          {mobileMode === 'default' && (
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:text-foreground md:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          )}
        </div>

        {/* --- Mobile Menu --- */}
        {mobileMode === 'default' && mobileMenuOpen && (
          <div className="border-t border-border pb-4 md:hidden">
            <div className="flex flex-col items-center gap-2 pt-4 text-center">
              <Link
                href="/"
                className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setMobileMenuOpen(false)}
              >
                Home
              </Link>
              <Link
                href="/pricing"
                className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setMobileMenuOpen(false)}
              >
                Pricing
              </Link>
              <Link
                href="/about"
                className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setMobileMenuOpen(false)}
              >
                About
              </Link>
              <hr className="my-2 border-border" />
              {isAuthenticated ? (
                <>
                  <Link
                    href="/dashboard"
                    className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Dashboard
                  </Link>
                  {!hideProfile && (
                    <Link
                      href="/dashboard/profile"
                      className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Profile
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={isLoggingOut}
                    className="w-full rounded-lg border border-border px-4 py-2 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoggingOut ? 'Logging out...' : 'Log out'}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    className="w-full rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        {signOutError && (
          <p className="pb-3 text-sm text-red-600" role="alert">
            {signOutError}
          </p>
        )}
      </div>
    </nav>
  );
}

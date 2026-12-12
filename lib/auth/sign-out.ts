// Client-side logout helper.
//
// Logout must go through the server: the activity cookie (rm_last_activity_at)
// is httpOnly, so `document.cookie` cannot clear it. If it survives logout, the
// next login is immediately treated as an inactivity timeout.

/** Signs out the current device. Throws if the server could not sign out. */
export async function signOutCurrentDevice(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });

  if (!response.ok) {
    throw new Error(`Logout failed with status ${response.status}`);
  }
}

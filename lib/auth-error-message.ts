import { isAuthApiError, isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';

export const AUTH_CONNECTION_MESSAGE =
  'We could not connect. Check your internet connection and try again.';
export const AUTH_UNEXPECTED_MESSAGE =
  'Something went wrong on our side. Please try again in a few minutes.';

/**
 * Turns a failed Supabase Auth call into text for the user. Mistakes the user
 * can fix (wrong password, weak password) keep Supabase's own wording; network
 * and server problems get a plain message instead of "Failed to fetch".
 */
export function getAuthErrorMessage(error: unknown): string {
  if (isAuthRetryableFetchError(error)) return AUTH_CONNECTION_MESSAGE;

  if (isAuthApiError(error)) {
    // 404 means the Supabase address is wrong, which the user cannot fix.
    return error.status === 404 || error.status >= 500 ? AUTH_UNEXPECTED_MESSAGE : error.message;
  }

  return isAuthError(error) && error.name !== 'AuthUnknownError'
    ? error.message
    : AUTH_UNEXPECTED_MESSAGE;
}

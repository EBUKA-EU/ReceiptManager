// Server-only: proof that a user confirmed their password a moment ago, needed
// before critical actions such as deleting an account.
//
// The proof is kept in a cookie, and anyone holding a session can send any
// cookie value they like. So the cookie is signed: it holds the time of the
// confirmation and an HMAC of that time and the user's id, which only the
// server can produce.

import { createHmac, timingSafeEqual } from 'node:crypto';

export const REAUTH_COOKIE_NAME = 'rm_recent_reauth_at';
const DEFAULT_REAUTH_WINDOW_MINUTES = 5;

/** How long a password confirmation lasts. */
export function getReauthWindowMinutes(): number {
  const configured = Number(process.env.REAUTH_WINDOW_MINUTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_REAUTH_WINDOW_MINUTES;
}

function sign(userId: string, confirmedAt: string, secret: string): Buffer {
  // The prefix keeps this signature from being valid for any other purpose.
  return createHmac('sha256', secret).update(`reauth:v1:${userId}:${confirmedAt}`).digest();
}

/** Cookie value recording that `userId` confirmed their password at `now`. */
export function createReauthToken(
  userId: string,
  secret: string,
  now: number = Date.now()
): string {
  return `${now}.${sign(userId, String(now), secret).toString('base64url')}`;
}

/** True when `token` was issued by this server, for this user, within the window. */
export function isReauthTokenValid(
  token: string | undefined,
  userId: string,
  secret: string,
  now: number = Date.now()
): boolean {
  const match = /^(\d{1,15})\.([\w-]{43})$/.exec(token ?? '');
  if (!match) return false;

  const [, confirmedAt, signature] = match;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(userId, confirmedAt, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;

  const age = now - Number(confirmedAt);
  return age >= 0 && age <= getReauthWindowMinutes() * 60 * 1000;
}

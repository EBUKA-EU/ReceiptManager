/**
 * True for the cookies that hold a Supabase session: `sb-<project>-auth-token`,
 * or `.0`, `.1`, ... when it is split into chunks.
 *
 * `sb-<project>-auth-token-code-verifier` is deliberately not matched. It is
 * created at sign-up or "Forgot password" and is needed again when the emailed
 * link is opened, so clearing it along with an old session breaks that link.
 */
export function isSupabaseSessionCookie(name: string): boolean {
  return /^sb-.*auth-token(\.\d+)?$/.test(name);
}

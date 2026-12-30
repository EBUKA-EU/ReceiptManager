// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy } from '@/lib/security/content-security-policy';

const supabaseUrl = 'https://project.supabase.co';

function directive(name: string, isProduction = true, url: string | undefined = supabaseUrl) {
  const policy = buildContentSecurityPolicy({ isProduction, supabaseUrl: url });
  return policy.split('; ').find((part) => part.startsWith(`${name} `));
}

describe('buildContentSecurityPolicy', () => {
  it('lets pages contact only the app, Supabase and the scan language data', () => {
    expect(directive('connect-src')).toBe(
      "connect-src 'self' https://project.supabase.co wss://project.supabase.co https://cdn.jsdelivr.net"
    );
  });

  it('allows eval in development only', () => {
    expect(directive('script-src')).not.toContain("'unsafe-eval'");
    expect(directive('script-src')).toContain("'wasm-unsafe-eval'");
    expect(directive('script-src', false)).toContain("'unsafe-eval'");
  });

  it('never opens up to every site when the Supabase address is wrong', () => {
    expect(directive('connect-src', true, 'not a url')).toBe(
      "connect-src 'self' https://cdn.jsdelivr.net"
    );
  });
});
